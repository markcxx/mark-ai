import { create } from "zustand";
export type PersonalSkill = {
  id: string;
  name: string;
  description: string;
  prompt: string;
  command: string;
};
export const useSkills = create<{ items: PersonalSkill[] }>(() => ({ items: [] }));
export function saveSkill(skill: PersonalSkill) {
  useSkills.setState((s) => ({ items: [skill, ...s.items.filter((k) => k.id !== skill.id)] }));
}
export function removeSkill(id: string) {
  useSkills.setState((s) => ({ items: s.items.filter((k) => k.id !== id) }));
}
