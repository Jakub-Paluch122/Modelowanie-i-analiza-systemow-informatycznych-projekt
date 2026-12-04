// Długość tekstu po obcięciu spacji, liczona w znakach Unicode tak jak w backendzie (emoji to jeden znak).
export function textLength(value: string | null | undefined): number {
  return [...(value ?? '').trim()].length;
}
