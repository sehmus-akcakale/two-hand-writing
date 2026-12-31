def subsets(nums):
    result = []
    chosen = []

    def explore(start):
        result.append(chosen[:])
        for i in range(start, len(nums)):
            chosen.append(nums[i])
            explore(i + 1)
            chosen.pop()

    explore(0)
    return result
