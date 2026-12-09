import { DataObject, typeNameOf } from './DataObject';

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

export class DuplicateTypeError extends Error {}
export class MangledNameError extends Error {}

/**
 * Type name → class, for hydration to turn a saved `type` back into something
 * it can allocate.
 *
 * Populated explicitly. The twelve `ConstructorRegistry` instances already hold
 * most of the concrete classes and can be handed over wholesale with
 * `registerFrom`, but entity classes that live nowhere else — `City`, `Unit`,
 * `Tile` — have to be registered by their packages.
 */
export class ClassRegistry {
  private _classes: Map<string, SaveableClass> = new Map();
  private _aliases: Map<string, SaveableClass> = new Map();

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
  register(...classes: SaveableClass[]): void {
    classes.forEach((Class) => {
      const name = typeNameOf(Class);

      if (name.length <= 1) {
        throw new MangledNameError(
          `Refusing to register a class as '${name}'. A name this short means ` +
            'the bundle has been minified without `keepNames: true`, and ' +
            'saves written now would be unreadable by any other build. Either ' +
            'restore `keepNames` or give the class an explicit `static type`.'
        );
      }

      const existing = this._classes.get(name);

      if (existing && existing !== Class) {
        throw new DuplicateTypeError(
          `Two classes claim the type '${name}'. A save recording it would be ` +
            'ambiguous, so hydration cannot be allowed to guess. Give one of ' +
            'them an explicit `static type`.'
        );
      }

      const aliased = this._aliases.get(name);

      if (aliased && aliased !== Class) {
        throw new DuplicateTypeError(
          `'${name}' is what saves called ${typeNameOf(aliased)} before it ` +
            'was renamed, so another class can’t take it: those saves would ' +
            'load as the wrong type.'
        );
      }

      const aliases = Object.prototype.hasOwnProperty.call(Class, 'aliases')
        ? Class.aliases ?? []
        : [];

      // Every alias is checked before anything is kept, so a refused class
      // leaves none of its names behind.
      aliases.forEach((alias) => this.checkAlias(alias, Class));

      this._classes.set(name, Class);
      aliases.forEach((alias) => this._aliases.set(alias, Class));
    });
  }

  /**
   * Loads a save's `name` as `Class`: the name `Class` had before it was
   * renamed (`ReligionAdvance` was `Religion`), so saves made before still
   * load. Written saves use the class's own name. Refused, as a duplicate is,
   * for a name another class has, or is already an alias of, and for a name
   * short enough to be a minifier's.
   */
  alias(name: string, Class: SaveableClass): void {
    this.checkAlias(name, Class);

    this._aliases.set(name, Class);
  }

  /** Throws, naming `name`, if it can't be an alias of `Class`. */
  private checkAlias(name: string, Class: SaveableClass): void {
    if (typeof name !== 'string' || name.length <= 1) {
      throw new MangledNameError(
        `Refusing '${name}' as an alias of ${typeNameOf(Class)}: a name ` +
          'this short is a minifier artefact, not one a save was written with.'
      );
    }

    const registered = this._classes.get(name),
      aliased = this._aliases.get(name);

    if (
      (registered && registered !== Class) ||
      (aliased && aliased !== Class)
    ) {
      throw new DuplicateTypeError(
        `'${name}' can’t be an alias of ${typeNameOf(Class)}: ` +
          `${typeNameOf((registered ?? aliased)!)} has it, so a save naming ` +
          'it would be ambiguous.'
      );
    }
  }

  /**
   * Every class in a `ConstructorRegistry`-shaped registry.
   *
   * Structural rather than an import of `ConstructorRegistry`, so this stays
   * usable from anything holding a list of classes and `core-data-object` does
   * not grow a dependency for one method signature.
   */
  registerFrom(registry: { entries(): unknown[] }): void {
    this.register(
      ...(registry
        .entries()
        .filter(
          (entry) => typeof entry === 'function'
        ) as unknown as SaveableClass[])
    );
  }

  /** The class a save's `name` is: its own name, or one it had (`alias`). */
  get(name: string): SaveableClass | null {
    return this._classes.get(name) ?? this._aliases.get(name) ?? null;
  }

  /** Whether a save's `name` loads: a class's own name or an alias. */
  has(name: string): boolean {
    return this._classes.has(name) || this._aliases.has(name);
  }

  /** The names saves made before a rename call classes by, each with its class's own name now. */
  aliases(): [string, string][] {
    return [...this._aliases]
      .map(([alias, Class]): [string, string] => [alias, typeNameOf(Class)])
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  }

  names(): string[] {
    return [...this._classes.keys()].sort();
  }

  get length(): number {
    return this._classes.size;
  }
}

export const instance = new ClassRegistry();

export default ClassRegistry;
