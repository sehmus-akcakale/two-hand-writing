def length_of_longest_substring(s):
    last_seen = {}
    start = best = 0
    for i, ch in enumerate(s):
        start = max(start, last_seen.get(ch, -1) + 1)
        last_seen[ch] = i
        best = max(best, i - start + 1)
    return best
