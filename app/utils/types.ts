/** Type-level helpers shared by the client and the Worker. */

/** Flattens an intersection so editors and errors show plain properties. */
export type Simplify<T> = { [K in keyof T]: T[K] } & {}

type OptionalKeys<T> = {
  [K in keyof T]-?: undefined extends T[K] ? K : never
}[keyof T]

/** Turns `key: T | undefined` into `key?: T`, as `defined()` does at runtime. */
export type Defined<T> = Simplify<
  { [K in Exclude<keyof T, OptionalKeys<T>>]: T[K] } & {
    [K in OptionalKeys<T>]?: Exclude<T[K], undefined>
  }
>

/** `"{count} of {total}"` -> `"count" | "total"` */
export type Placeholders<Template extends string> =
  Template extends `${string}{${infer Name}}${infer Rest}`
    ? Name | Placeholders<Rest>
    : never

/** Resolves to `true` only when both unions have the same members. */
export type SameUnion<A, B> = [A] extends [B]
  ? [B] extends [A]
    ? true
    : false
  : false

/** An in-app link. */
export type AppPath = `/${string}`
