import { DefaultScheduler, type Grade } from 'ts-fsrs'
import { cardId, db, SCHEMA_VERSION, SIDES, type Review, type SavedCard, type SavedMeaning, type Side } from './db'
import { listWords } from './words'

// Pinned, so that an update of the library doesn't change how saved cards are scheduled.
// Without allowModelOverride, "Again" on a well-known card would come back hours later, not in minutes.
const scheduler = DefaultScheduler({
  version: 'FSRS-7',
  desiredRetention: 0.9,
  learningSteps: ['1m', '10m'],
  relearningSteps: ['10m'],
  allowModelOverride: false,
})

export const GRADES = [1, 2, 3, 4] as const satisfies Grade[]

export interface StudyCard {
  id: string
  side: Side
  meaning: SavedMeaning
  /** Missing until the first review. */
  saved?: SavedCard
  /** The user's notes on the words that led to this card. */
  notes: string[]
  /** Right answers of other cards that ask the same thing, to say which one is not meant. */
  not: string[]
}

export const question = (c: { side: Side; meaning: SavedMeaning }) =>
  c.side === 'forward' ? c.meaning.word : c.meaning.translation
export const answer = (c: { side: Side; meaning: SavedMeaning }) =>
  c.side === 'forward' ? c.meaning.translation : c.meaning.word

/** Every card of the starred words: two for each meaning, however many words share it. */
export async function loadCards(): Promise<StudyCard[]> {
  return db.transaction('r', db.words, db.meanings, db.cards, async () => {
    const notes = new Map<string, Set<string>>()
    for (const word of await listWords()) {
      if (!word.starred) continue
      for (const id of word.meaningIds) {
        if (!notes.has(id)) notes.set(id, new Set())
        if (word.note.trim()) notes.get(id)!.add(word.note.trim())
      }
    }
    const meanings = (await db.meanings.bulkGet([...notes.keys()]))
      .filter((m) => m !== undefined)
      .filter((m) => m.deletedAt === null && m.translation.trim() !== '')
    const saved = new Map((await db.cards.toArray()).filter((c) => c.deletedAt === null).map((c) => [c.id, c]))
    const cards = SIDES.flatMap((side) =>
      meanings.map((meaning): StudyCard => {
        const id = cardId(meaning.id, side)
        return { id, side, meaning, saved: saved.get(id), notes: [...notes.get(meaning.id)!], not: [] }
      }),
    )
    const asks = (c: StudyCard) => `${c.side}|${c.meaning.direction}|${c.meaning.pos}|${question(c)}`
    const alike = new Map<string, StudyCard[]>()
    for (const c of cards) alike.set(asks(c), [...(alike.get(asks(c)) ?? []), c])
    for (const c of cards) {
      const use = c.meaning.description
      const others = alike.get(asks(c))!.filter((o) => !use || o.meaning.description === use)
      c.not = [...new Set(others.map(answer))].filter((a) => a !== answer(c))
    }
    return cards
  })
}

export function endOfDay(now: number): number {
  const d = new Date(now)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime()
}

/** Cards to review before midnight, including new ones. */
export const dueToday = (cards: StudyCard[], now: number) =>
  cards.filter((c) => !c.saved || c.saved.dueAt < endOfDay(now))

/**
 * The next card to show: ones being learned whose wait is over, then reviews, then new cards, and
 * when nothing else is left the ones still waiting.
 */
export function pickNext(cards: StudyCard[], now: number, previous?: StudyCard): StudyCard | undefined {
  const group = ({ saved }: StudyCard) => {
    if (!saved) return 2
    if (saved.scheduleStatus === 'review') return 1
    return saved.dueAt <= now ? 0 : 3
  }
  const due = dueToday(cards, now).sort(
    (a, b) => group(a) - group(b) || (a.saved?.dueAt ?? 0) - (b.saved?.dueAt ?? 0),
  )
  // The other side of the card just seen would give its answer away.
  return due.find((c) => c.meaning.id !== previous?.meaning.id) ?? due[0]
}

type Scheduler = Awaited<typeof scheduler>

const toCard = (s: Scheduler, id: string, saved: SavedCard | undefined, now: Date) =>
  saved
    ? {
        ...s.newCard({ now }),
        cardId: id,
        state: saved.state,
        scheduleStatus: saved.scheduleStatus,
        dueAt: new Date(saved.dueAt),
        lastReviewAt: saved.lastReviewAt === null ? null : new Date(saved.lastReviewAt),
        stability: saved.stability,
        stabilityFast: saved.stabilityFast,
        difficulty: saved.difficulty,
        reps: saved.reps,
        lapses: saved.lapses,
        scheduledDays: saved.scheduledDays,
        learningStep: saved.learningStep,
      }
    : { ...s.newCard({ now }), cardId: id }

/** How long until the card returns for each answer, in milliseconds: Again, Hard, Good, Easy. */
export async function previewWaits(card: StudyCard, now = Date.now()): Promise<number[]> {
  const s = await scheduler
  const at = new Date(now)
  const waits = [...s.preview({ card: toCard(s, card.id, card.saved, at), now: at })]
  return GRADES.map((g) => waits.find((p) => p.grade === g)!.card.dueAt.getTime() - now)
}

/** Records an answer and schedules the card's next review. */
export async function reviewCard(
  { id, side, meaning }: Pick<StudyCard, 'id' | 'side' | 'meaning'>,
  grade: Grade,
  { now = Date.now(), source = 'flashcard' as Review['source'] } = {},
): Promise<SavedCard> {
  const s = await scheduler
  return db.transaction('rw', db.cards, db.reviews, async () => {
    const old = await db.cards.get(id)
    const before = old?.deletedAt === null ? old : undefined
    const at = new Date(now)
    const { card } = s.review({ card: toCard(s, id, before, at), grade, now: at })
    const saved: SavedCard = {
      id,
      meaningId: meaning.id,
      side,
      dueAt: card.dueAt.getTime(),
      lastReviewAt: now,
      state: card.state,
      scheduleStatus: card.scheduleStatus,
      stability: card.stability,
      stabilityFast: card.stabilityFast,
      difficulty: card.difficulty,
      reps: card.reps,
      lapses: card.lapses,
      scheduledDays: card.scheduledDays,
      learningStep: card.learningStep,
      createdAt: before?.createdAt ?? now,
      updatedAt: now,
      deletedAt: null,
      schemaVersion: SCHEMA_VERSION,
    }
    await db.cards.put(saved)
    await db.reviews.add({
      id: crypto.randomUUID(),
      cardId: id,
      rating: grade,
      reviewedAt: now,
      elapsedDays: before?.lastReviewAt ? (now - before.lastReviewAt) / 86_400_000 : 0,
      scheduledDays: card.scheduledDays,
      source,
    })
    return saved
  })
}
