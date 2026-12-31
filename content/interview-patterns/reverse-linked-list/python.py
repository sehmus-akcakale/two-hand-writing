def reverse_list(head):
    previous = None
    current = head
    while current:
        rest = current.next
        current.next = previous
        previous = current
        current = rest
    return previous
