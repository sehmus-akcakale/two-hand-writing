import java.util.*;

class Solution {
    public boolean isValid(String s) {
        Map<Character, Character> pairs = Map.of(')', '(', ']', '[', '}', '{');
        Deque<Character> stack = new ArrayDeque<>();
        for (char ch : s.toCharArray()) {
            if (!pairs.containsKey(ch)) {
                stack.push(ch);
            } else if (!pairs.get(ch).equals(stack.poll())) {
                return false;
            }
        }
        return stack.isEmpty();
    }
}
