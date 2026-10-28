export type Achievement = {
  code: string;
  title: string;
  description: string;
  unlocked: boolean;
};

export const achievements: Achievement[] = [
  {
    code: "ACH-001",
    title: "First Contact",
    description: "Complete a first touchdown without breaking the lander.",
    unlocked: true,
  },
  {
    code: "ACH-002",
    title: "Soft Falling",
    description: "Land with a vertical speed under 10.",
    unlocked: true,
  },
  {
    code: "ACH-003",
    title: "Full Tank",
    description: "Touch down using less than a quarter of the fuel.",
    unlocked: false,
  },
  {
    code: "ACH-004",
    title: "Hard Landing",
    description: "Land with a vertical speed over 200.",
    unlocked: false,
  },
  {
    code: "ACH-005",
    title: "No Brakes",
    description: "Complete a descent without firing the engine once.",
    unlocked: false,
  },
  {
    code: "ACH-006",
    title: "Time Attack Cleared",
    description: "Finish a time attack run with fuel to spare.",
    unlocked: false,
  },
  {
    code: "ACH-007",
    title: "Ridge Runner",
    description: "Cross five peaks in a single descent.",
    unlocked: false,
  },
  {
    code: "ACH-008",
    title: "Century",
    description: "Score 1000 points in endless mode.",
    unlocked: false,
  },
];
