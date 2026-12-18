export const TRAITS = [
  'talent_grind',
  'flair_discipline',
  'attack_defence',
  'loyalty_ambition',
  'star_system',
  'risk_control',
  'heart_head',
  'underdog_winner',
] as const

export type Trait = (typeof TRAITS)[number]
export type TraitScores = Record<Trait, number>

export const TRAIT_LABELS: Record<Trait, [string, string]> = {
  talent_grind: ['Talent', 'Grind'],
  flair_discipline: ['Flair', 'Discipline'],
  attack_defence: ['Attack', 'Defence'],
  loyalty_ambition: ['Loyalty', 'Ambition'],
  star_system: ['Star', 'System'],
  risk_control: ['Risk', 'Control'],
  heart_head: ['Heart', 'Head'],
  underdog_winner: ['Underdog', 'Winner'],
}
