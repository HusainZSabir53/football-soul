import { asks, type Turn } from './interview'
import type { ChatMsg } from './llm'
import { cutAtWord, WHY_MAX } from './pick'
import type { Profile } from './profiles'
import type { SoulResult } from './resultToken'
import { shortlist } from './shortlist'
import { TRAITS, type Trait, type TraitScores } from './traits'

// The interview without the AI, for when every model's daily quota or the monthly budget is spent.
// Each answer moves its trait towards the first label (negative) or the second (positive) of TRAIT_LABELS.
type Question = { trait: Trait; text: string; choices: [string, number][] }

export const SCRIPT: Question[] = [
  { trait: 'talent_grind', text: "Last minute, you're on the penalty spot. Trust your gut or the shot you've drilled a hundred times?", choices: [['Trust my gut', -4], ['The drilled one', 4], ['Bit of both', 0]] },
  { trait: 'flair_discipline', text: 'Five-a-side with mates. You spot a gap for a cheeky nutmeg. Go for it or play the simple pass?', choices: [['Nutmeg, obviously', -4], ['Simple pass', 4]] },
  { trait: 'attack_defence', text: "You're 1-0 up with ten minutes left. Go for a second or shut up shop?", choices: [['Go for the second', -4], ['Shut up shop', 4]] },
  { trait: 'loyalty_ambition', text: 'A bigger club wants you, but your mates are staying. Do you go?', choices: [['Stay with my mates', -4], ['Chase the dream', 4]] },
  { trait: 'star_system', text: 'Big group project. Are you the one who carries it, or the one who keeps everyone on track?', choices: [['I carry it', -4], ['I keep us on track', 4]] },
  { trait: 'risk_control', text: 'A big choice lands on you. Jump straight in or plan it out first?', choices: [['Jump straight in', -4], ['Plan it out', 4]] },
  { trait: 'heart_head', text: 'Your gut says one thing, the stats say another. Who wins?', choices: [['My gut', -4], ['The stats', 4]] },
  { trait: 'underdog_winner', text: "Cup final between two teams you don't care about. Who are you cheering for?", choices: [['The underdog', -4], ['The big favourite', 4]] },
]

const INTRO = "Right, quick-fire round. Just tap an answer! "
// 15 asks and 15 answers fill the 30-message history limit.
const MAX_ASKS = 15

const scriptedQuestion = (m: ChatMsg) => (m.role === 'ai' ? SCRIPT.find((q) => m.text.endsWith(q.text)) : undefined)

// Each answered scripted question with the choice the fan tapped; a typed answer matches no choice.
function answers(history: ChatMsg[]): { q: Question; choice?: [string, number] }[] {
  return history.flatMap((m, i) => {
    const q = scriptedQuestion(m)
    const reply = history[i + 1]
    if (!q || reply?.role !== 'user') return []
    return [{ q, choice: q.choices.find(([text]) => text === reply.text.trim()) }]
  })
}

// [adjective, noun] for each end of each trait, so the soul names the fan's two strongest traits.
const POLES: Record<Trait, [[string, string], [string, string]]> = {
  talent_grind: [['Gifted', 'Natural'], ['Relentless', 'Grafter']],
  flair_discipline: [['Fearless', 'Maverick'], ['Steady', 'Professional']],
  attack_defence: [['Attacking', 'Spark'], ['Rock-Solid', 'Guardian']],
  loyalty_ambition: [['Loyal', 'One-Club Hero'], ['Ambitious', 'Climber']],
  star_system: [['Bold', 'Showstopper'], ['Selfless', 'Playmaker']],
  risk_control: [['Daring', 'Gambler'], ['Calm', 'Organiser']],
  heart_head: [['Passionate', 'Dreamer'], ['Clever', 'Tactician']],
  underdog_winner: [['Scrappy', 'Rebel'], ['Winning', 'Champion']],
}

function soulName(scores: TraitScores): string {
  const ranked = TRAITS.filter((t) => scores[t] !== 0).sort((a, b) => Math.abs(scores[b]) - Math.abs(scores[a]))
  if (!ranked.length) return 'The Wildcard'
  const pole = (t: Trait) => POLES[t][scores[t] > 0 ? 1 : 0]
  const [first, second] = ranked
  return second ? `The ${pole(first)[0]} ${pole(second)[1]}` : `The ${pole(first)[0]} ${pole(first)[1]}`
}

export type ScriptedStep = { kind: 'ask'; turn: Extract<Turn, { kind: 'ask' }> } | { kind: 'result'; result: SoulResult }

export function scriptedStep(history: ChatMsg[], profiles: Profile[]): ScriptedStep {
  const asked = new Set(history.flatMap((m) => (m.role === 'ai' && m.trait ? [m.trait] : [])))
  const next = SCRIPT.find((q) => !asked.has(q.trait) && !history.some((m) => scriptedQuestion(m) === q))
  if (next && asks(history).length < MAX_ASKS) {
    const intro = history.some((m) => scriptedQuestion(m)) ? '' : INTRO
    return { kind: 'ask', turn: { kind: 'ask', text: intro + next.text, choices: next.choices.map(([c]) => c), trait: next.trait } }
  }

  const given = answers(history)
  const scores = Object.fromEntries(TRAITS.map((t) => [t, 0])) as TraitScores
  for (const { q, choice } of given) if (choice) scores[q.trait] = choice[1]
  const list = shortlist(scores, profiles)
  const [player, legend, team, style] = [list.player[0], list.legend[0], list.team[0], list.style[0]]
  const quotes = given
    .filter((a) => a.choice && a.choice[1] !== 0)
    .slice(0, 2)
    .map((a) => `'${a.choice![0]}'`)
  const said = quotes.length ? `You said ${quotes.join(' and ')}. ` : ''
  return {
    kind: 'result',
    result: {
      soul: soulName(scores),
      playerId: player.id,
      legendId: legend.id,
      teamId: team.id,
      styleId: style.id,
      why: cutAtWord(`${said}That's why we picked ${team.name}, ${player.name}, ${legend.name} and ${style.name.toLowerCase()}.`, WHY_MAX),
    },
  }
}
