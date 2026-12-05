/** A stylesheet the bundle imports as text and mounts at runtime. */
declare module '*.css' {
  const text: string
  export default text
}
