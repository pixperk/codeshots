/**
 * An empty stand-in for a Node builtin.
 *
 * Some Prettier plugins ship a UMD build whose CommonJS branch names `fs` and
 * `path` even though the browser branch never reaches them. A bundler sees the
 * requires regardless, so they are resolved here to nothing rather than the
 * plugin being dropped.
 */
export default {};
