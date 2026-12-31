export interface Case {
  args: unknown[];
  expected: unknown;
}

/** content/<pack>/<lesson>/cases.json */
export interface CasesFile {
  /** Function or method name per exercise id. */
  entry: Record<string, string>;
  /** Java type names, also used to build linked lists and trees. */
  params: string[];
  returns: string;
  /** `unordered`: order of the result does not matter, at any depth. */
  compare: 'exact' | 'unordered';
  cases: Case[];
}

export interface SolutionJob {
  slug: string;
  code: string;
  entry: string;
  params: string[];
  returns: string;
  cases: Case[];
}
