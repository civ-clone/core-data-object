"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.instance = exports.ClassRegistry = exports.MangledNameError = exports.DuplicateTypeError = void 0;
const DataObject_1 = require("./DataObject");
class DuplicateTypeError extends Error {
}
exports.DuplicateTypeError = DuplicateTypeError;
class MangledNameError extends Error {
}
exports.MangledNameError = MangledNameError;
/**
 * Type name → class, for hydration to turn a saved `type` back into something
 * it can allocate.
 *
 * Populated explicitly. The twelve `ConstructorRegistry` instances already hold
 * most of the concrete classes and can be handed over wholesale with
 * `registerFrom`, but entity classes that live nowhere else — `City`, `Unit`,
 * `Tile` — have to be registered by their packages.
 */
class ClassRegistry {
    constructor() {
        this._classes = new Map();
        this._aliases = new Map();
    }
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
    register(...classes) {
        classes.forEach((Class) => {
            var _a;
            const name = (0, DataObject_1.typeNameOf)(Class);
            if (name.length <= 1) {
                throw new MangledNameError(`Refusing to register a class as '${name}'. A name this short means ` +
                    'the bundle has been minified without `keepNames: true`, and ' +
                    'saves written now would be unreadable by any other build. Either ' +
                    'restore `keepNames` or give the class an explicit `static type`.');
            }
            const existing = this._classes.get(name);
            if (existing && existing !== Class) {
                throw new DuplicateTypeError(`Two classes claim the type '${name}'. A save recording it would be ` +
                    'ambiguous, so hydration cannot be allowed to guess. Give one of ' +
                    'them an explicit `static type`.');
            }
            const aliased = this._aliases.get(name);
            if (aliased && aliased !== Class) {
                throw new DuplicateTypeError(`'${name}' is what saves called ${(0, DataObject_1.typeNameOf)(aliased)} before it ` +
                    'was renamed, so another class can’t take it: those saves would ' +
                    'load as the wrong type.');
            }
            const aliases = Object.prototype.hasOwnProperty.call(Class, 'aliases')
                ? (_a = Class.aliases) !== null && _a !== void 0 ? _a : []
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
    alias(name, Class) {
        this.checkAlias(name, Class);
        this._aliases.set(name, Class);
    }
    /** Throws, naming `name`, if it can't be an alias of `Class`. */
    checkAlias(name, Class) {
        if (typeof name !== 'string' || name.length <= 1) {
            throw new MangledNameError(`Refusing '${name}' as an alias of ${(0, DataObject_1.typeNameOf)(Class)}: a name ` +
                'this short is a minifier artefact, not one a save was written with.');
        }
        const registered = this._classes.get(name), aliased = this._aliases.get(name);
        if ((registered && registered !== Class) ||
            (aliased && aliased !== Class)) {
            throw new DuplicateTypeError(`'${name}' can’t be an alias of ${(0, DataObject_1.typeNameOf)(Class)}: ` +
                `${(0, DataObject_1.typeNameOf)((registered !== null && registered !== void 0 ? registered : aliased))} has it, so a save naming ` +
                'it would be ambiguous.');
        }
    }
    /**
     * Every class in a `ConstructorRegistry`-shaped registry.
     *
     * Structural rather than an import of `ConstructorRegistry`, so this stays
     * usable from anything holding a list of classes and `core-data-object` does
     * not grow a dependency for one method signature.
     */
    registerFrom(registry) {
        this.register(...registry
            .entries()
            .filter((entry) => typeof entry === 'function'));
    }
    /** The class a save's `name` is: its own name, or one it had (`alias`). */
    get(name) {
        var _a, _b;
        return (_b = (_a = this._classes.get(name)) !== null && _a !== void 0 ? _a : this._aliases.get(name)) !== null && _b !== void 0 ? _b : null;
    }
    /** Whether a save's `name` loads: a class's own name or an alias. */
    has(name) {
        return this._classes.has(name) || this._aliases.has(name);
    }
    /** The names saves made before a rename call classes by, each with its class's own name now. */
    aliases() {
        return [...this._aliases]
            .map(([alias, Class]) => [alias, (0, DataObject_1.typeNameOf)(Class)])
            .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    }
    names() {
        return [...this._classes.keys()].sort();
    }
    get length() {
        return this._classes.size;
    }
}
exports.ClassRegistry = ClassRegistry;
exports.instance = new ClassRegistry();
exports.default = ClassRegistry;
//# sourceMappingURL=ClassRegistry.js.map