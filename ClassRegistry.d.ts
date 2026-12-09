/**
 * What hydration needs of a class, and no more.
 *
 * `prototype` rather than a constructor signature, deliberately: loading calls
 * `Object.create(Type.prototype)` and never `new Type()`, which is the whole
 * point of the `#private` → `private` migration. Typing this as
 * `IConstructor<DataObject>` would additionally exclude every `abstract` class,
 * and abstract classes are exactly the ones a save never names but a registry
 * may still be handed.
 */
export type SaveableClass = {
  /**
   * `object`, not `DataObject`, and that is a deliberate widening.
   *
   * It was first made because `DataObject._keys` was typed `(keyof this)[]`,
   * which made no subclass that added a public member assignable to its base
   * (civ-clone/web-renderer#21, since fixed). It stays wide because that is all
   * the use needs: this registry reads `name` and `type`, and hands `prototype`
   * to `Object.create` for the hydrator to fill.
   */
  prototype: object;
  name: string;
  type?: string;
  /**
   * The names saves made before the class was renamed call it by, which still
   * load as it. The class's own, never an ancestor's: a subclass is another
   * type, which no old save named.
   */
  aliases?: readonly string[];
};
export declare class DuplicateTypeError extends Error {}
export declare class MangledNameError extends Error {}
/**
 * Type name → class, for hydration to turn a saved `type` back into something
 * it can allocate.
 *
 * Populated explicitly. The twelve `ConstructorRegistry` instances already hold
 * most of the concrete classes and can be handed over wholesale with
 * `registerFrom`, but entity classes that live nowhere else — `City`, `Unit`,
 * `Tile` — have to be registered by their packages.
 */
export declare class ClassRegistry {
  private _classes;
  private _aliases;
  /**
   * Register one or more classes under `type` if declared, `name` otherwise.
   *
   * Two refusals, both of which would otherwise surface as a corrupt save
   * rather than as an error:
   *
   * **A name of one character or less.** `02-design-review.md` §7 records that
   * the whole identity scheme rests on `keepNames: true` in `esbuild.js` —
   * drop it and every class becomes `t`, `n`, `e`. Saves would then be written
   * with single-letter types and be unreadable by any other build. An explicit
   * `static type` on all 303 classes is the real fix and is 243 packages of
   * work; refusing the mangled case costs nothing and turns a silent
   * corruption into a startup failure. It cannot false-positive: the shortest
   * real class name in the engine is `Or`, at two characters, and that is a
   * rule combinator rather than a `DataObject`.
   *
   * **A duplicate.** Two classes claiming one name means a save's `type` is
   * ambiguous and hydration would pick whichever registered last. This is also
   * the second line of defence against mangling, since names collide long
   * before all 517 of them are exhausted.
   */
  register(...classes: SaveableClass[]): void;
  /**
   * Loads a save's `name` as `Class`: the name `Class` had before it was
   * renamed (`ReligionAdvance` was `Religion`), so saves made before still
   * load. Written saves use the class's own name. Refused, as a duplicate is,
   * for a name another class has, or is already an alias of, and for a name
   * short enough to be a minifier's.
   */
  alias(name: string, Class: SaveableClass): void;
  /** Throws, naming `name`, if it can't be an alias of `Class`. */
  private checkAlias;
  /**
   * Every class in a `ConstructorRegistry`-shaped registry.
   *
   * Structural rather than an import of `ConstructorRegistry`, so this stays
   * usable from anything holding a list of classes and `core-data-object` does
   * not grow a dependency for one method signature.
   */
  registerFrom(registry: { entries(): unknown[] }): void;
  /** The class a save's `name` is: its own name, or one it had (`alias`). */
  get(name: string): SaveableClass | null;
  /** Whether a save's `name` loads: a class's own name or an alias. */
  has(name: string): boolean;
  /** The names saves made before a rename call classes by, each with its class's own name now. */
  aliases(): [string, string][];
  names(): string[];
  get length(): number;
}
export declare const instance: ClassRegistry;
export default ClassRegistry;
