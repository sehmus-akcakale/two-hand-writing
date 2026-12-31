def can_finish_all(count, rules):
    unlocks = [[] for _ in range(count)]
    waiting = [0] * count
    for before, after in rules:
        unlocks[before].append(after)
        waiting[after] += 1
    ready = [c for c in range(count) if waiting[c] == 0]
    finished = 0
    while ready:
        course = ready.pop()
        finished += 1
        for after in unlocks[course]:
            waiting[after] -= 1
            if waiting[after] == 0:
                ready.append(after)
    return finished == count
