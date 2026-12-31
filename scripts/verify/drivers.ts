import type { SolutionJob } from './types.ts';

/**
 * One driver program per language. Each runs every job in a single process and
 * prints one JSON line per case: {"slug","index","value"} or {"slug","index","error"}.
 * Linked lists travel as arrays, trees as level-order arrays with nulls.
 */

export const PYTHON_DRIVER = String.raw`
import copy, json, sys

class ListNode:
    def __init__(self, val=0, next=None):
        self.val, self.next = val, next

class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val, self.left, self.right = val, left, right

def to_list(items):
    head = None
    for item in reversed(items):
        head = ListNode(item, head)
    return head

def to_tree(items):
    if not items or items[0] is None:
        return None
    root = TreeNode(items[0])
    queue, i = [root], 1
    for node in queue:
        for side in ("left", "right"):
            if i < len(items) and items[i] is not None:
                child = TreeNode(items[i])
                setattr(node, side, child)
                queue.append(child)
            i += 1
    return root

def from_list(node):
    out = []
    while node and len(out) < 10000:
        out.append(node.val)
        node = node.next
    return out

def from_tree(root):
    out, queue = [], [root]
    for node in queue:
        out.append(node.val if node else None)
        if node:
            queue += [node.left, node.right]
    while out and out[-1] is None:
        out.pop()
    return out

LOAD = {"ListNode": to_list, "TreeNode": to_tree, "ListNode[]": lambda xs: [to_list(x) for x in xs]}
DUMP = {"ListNode": from_list, "TreeNode": from_tree}

for job in json.load(open(sys.argv[1], encoding="utf-8")):
    scope = {"ListNode": ListNode, "TreeNode": TreeNode, "__name__": "solution"}
    failure = None
    try:
        exec(compile(job["code"], job["slug"], "exec"), scope)
        solve = scope[job["entry"]]
    except Exception as error:
        failure = repr(error)
    for index, case in enumerate(job["cases"]):
        line = {"slug": job["slug"], "index": index}
        try:
            if failure:
                raise RuntimeError(failure)
            args = [LOAD.get(t, lambda x: x)(a) for t, a in zip(job["params"], copy.deepcopy(case["args"]))]
            line["value"] = DUMP.get(job["returns"], lambda x: x)(solve(*args))
        except Exception as error:
            line["error"] = repr(error)
        print(json.dumps(line))
`;

export const JAVASCRIPT_DRIVER = String.raw`
const { readFileSync } = require('node:fs');

class ListNode {
  constructor(val = 0, next = null) { this.val = val; this.next = next; }
}
class TreeNode {
  constructor(val = 0, left = null, right = null) { this.val = val; this.left = left; this.right = right; }
}
const toList = (items) => items.reduceRight((next, val) => new ListNode(val, next), null);
function toTree(items) {
  if (!items.length || items[0] === null) return null;
  const root = new TreeNode(items[0]);
  const queue = [root];
  let i = 1;
  for (const node of queue) {
    for (const side of ['left', 'right']) {
      if (i < items.length && items[i] !== null) queue.push((node[side] = new TreeNode(items[i])));
      i += 1;
    }
  }
  return root;
}
function fromList(node) {
  const out = [];
  for (; node && out.length < 10000; node = node.next) out.push(node.val);
  return out;
}
function fromTree(root) {
  const out = [];
  const queue = [root];
  for (const node of queue) {
    out.push(node ? node.val : null);
    if (node) queue.push(node.left, node.right);
  }
  while (out.length && out.at(-1) === null) out.pop();
  return out;
}
const load = { ListNode: toList, TreeNode: toTree, 'ListNode[]': (xs) => xs.map(toList) };
const dump = { ListNode: fromList, TreeNode: fromTree };
const same = (x) => x;

for (const job of JSON.parse(readFileSync(process.argv[2], 'utf8'))) {
  let solve;
  let failure;
  try {
    const build = new Function('ListNode', 'TreeNode', '"use strict";\n' + job.code + '\nreturn ' + job.entry + ';');
    solve = build(ListNode, TreeNode);
  } catch (error) {
    failure = error;
  }
  job.cases.forEach((testCase, index) => {
    const line = { slug: job.slug, index };
    try {
      if (failure) throw failure;
      const args = structuredClone(testCase.args).map((a, i) => (load[job.params[i]] ?? same)(a));
      line.value = (dump[job.returns] ?? same)(solve(...args)) ?? null;
    } catch (error) {
      line.error = String(error);
    }
    console.log(JSON.stringify(line));
  });
}
`;

const JAVA_SUPPORT = String.raw`package support;
import java.util.*;

public class Support {
    public static ListNode list(int... items) {
        ListNode head = null;
        for (int i = items.length - 1; i >= 0; i--) head = new ListNode(items[i], head);
        return head;
    }
    public static TreeNode tree(Integer... items) {
        if (items.length == 0 || items[0] == null) return null;
        TreeNode root = new TreeNode(items[0]);
        List<TreeNode> queue = new ArrayList<>(List.of(root));
        int i = 1;
        for (int q = 0; q < queue.size(); q++) {
            TreeNode node = queue.get(q);
            if (i < items.length && items[i] != null) queue.add(node.left = new TreeNode(items[i]));
            i++;
            if (i < items.length && items[i] != null) queue.add(node.right = new TreeNode(items[i]));
            i++;
        }
        return root;
    }
    static String quote(String s) {
        return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n") + "\"";
    }
    public static String json(Object value) {
        if (value == null) return "null";
        if (value instanceof String || value instanceof Character) return quote(value.toString());
        if (value instanceof ListNode node) {
            List<Object> out = new ArrayList<>();
            for (; node != null && out.size() < 10000; node = node.next) out.add(node.val);
            return json(out);
        }
        if (value instanceof TreeNode root) {
            List<Object> out = new ArrayList<>();
            List<TreeNode> queue = new ArrayList<>();
            queue.add(root);
            for (int q = 0; q < queue.size(); q++) {
                TreeNode node = queue.get(q);
                out.add(node == null ? null : node.val);
                if (node != null) { queue.add(node.left); queue.add(node.right); }
            }
            while (!out.isEmpty() && out.get(out.size() - 1) == null) out.remove(out.size() - 1);
            return json(out);
        }
        if (value instanceof Collection<?> items) {
            StringJoiner joined = new StringJoiner(",", "[", "]");
            for (Object item : items) joined.add(json(item));
            return joined.toString();
        }
        if (value.getClass().isArray()) {
            StringJoiner joined = new StringJoiner(",", "[", "]");
            for (int i = 0; i < java.lang.reflect.Array.getLength(value); i++)
                joined.add(json(java.lang.reflect.Array.get(value, i)));
            return joined.toString();
        }
        return value.toString();
    }
    public interface Call { Object run() throws Exception; }
    public static void report(String slug, int index, boolean emptyIsList, Call call) {
        String body;
        try {
            Object value = call.run();
            body = "\"value\":" + (value == null && emptyIsList ? "[]" : json(value));
        } catch (Throwable error) {
            body = "\"error\":" + quote(error.toString());
        }
        System.out.println("{\"slug\":" + quote(slug) + ",\"index\":" + index + "," + body + "}");
    }
}
`;

const JAVA_NODES = {
  'support/ListNode.java': `package support;
public class ListNode {
    public int val; public ListNode next;
    public ListNode() {}
    public ListNode(int val) { this.val = val; }
    public ListNode(int val, ListNode next) { this.val = val; this.next = next; }
}
`,
  'support/TreeNode.java': `package support;
public class TreeNode {
    public int val; public TreeNode left, right;
    public TreeNode() {}
    public TreeNode(int val) { this.val = val; }
    public TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
}
`,
};

function javaLiteral(type: string, value: unknown): string {
  if (type === 'ListNode') return `list(${(value as number[]).join(', ')})`;
  if (type === 'TreeNode')
    return `tree(new Integer[]{${(value as unknown[]).map(String).join(', ')}})`;
  if (type === 'String') return JSON.stringify(value);
  if (type === 'char') return `'${String(value)}'`;
  if (type.endsWith('[]')) {
    const inner = type.slice(0, -2);
    const items = (value as unknown[]).map((item) => javaLiteral(inner, item)).join(', ');
    return `new ${type}{${items}}`;
  }
  const list = /^List<(.+)>$/.exec(type);
  if (list?.[1]) {
    const inner = list[1];
    return `new ArrayList<>(List.of(${(value as unknown[]).map((v) => javaLiteral(inner, v)).join(', ')}))`;
  }
  return String(value);
}

/** Java file path -> source. Each solution gets its own package. */
export function javaSources(jobs: readonly SolutionJob[]): Record<string, string> {
  const files: Record<string, string> = { 'support/Support.java': JAVA_SUPPORT, ...JAVA_NODES };
  const calls: string[] = [];
  jobs.forEach((job, jobIndex) => {
    const pkg = `s${jobIndex}`;
    const nodes = 'import support.ListNode; import support.TreeNode;';
    const visible = job.code.replace(/^class Solution\b/m, 'public class Solution');
    files[`${pkg}/Solution.java`] = `package ${pkg}; ${nodes}\n${visible}\n`;
    const emptyIsList = job.returns === 'ListNode' || job.returns === 'TreeNode';
    const body = job.cases.map((testCase, index) => {
      const args = testCase.args.map((arg, i) => javaLiteral(job.params[i] ?? '', arg)).join(', ');
      return `        report("${job.slug}", ${index}, ${emptyIsList}, () -> new ${pkg}.Solution().${job.entry}(${args}));`;
    });
    files[`main/Run${jobIndex}.java`] =
      `package main;\nimport java.util.*;\nimport static support.Support.*;\nclass Run${jobIndex} {\n    static void all() {\n${body.join('\n')}\n    }\n}\n`;
    calls.push(`        Run${jobIndex}.all();`);
  });
  files['main/Main.java'] =
    `package main;\npublic class Main {\n    public static void main(String[] args) {\n${calls.join('\n')}\n    }\n}\n`;
  return files;
}
