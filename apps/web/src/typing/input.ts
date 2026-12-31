/**
 * Turns browser input into text. Only the text produced counts, never the key,
 * so every keyboard layout, AltGr, dead keys and input methods work.
 *
 * The <textarea> keeps one space in it. Phone keyboards only report Backspace
 * when there is something to delete.
 */
export const SENTINEL = ' ';

export interface InputHandlers {
  insert(text: string, at: number): void;
  backspace(at: number): void;
  deleteWord(at: number): void;
  /** Text waiting for the next key, such as a dead key, or null. */
  compose(text: string | null): void;
  refusePaste(): void;
}

/** Letters that a phone keyboard sends while it still "composes" a word. */
const PLAIN_TEXT = /^[\p{Script=Latin}\p{N}\p{P}\p{S}\p{M}\s]*$/u;

export function attachInput(textarea: HTMLTextAreaElement, handlers: InputHandlers): () => void {
  let composing = false;
  /** Phone keyboards: what was already passed on from the open composition. */
  let committed: string[] | null = null;
  let lastKey = '';

  const reset = () => {
    textarea.value = SENTINEL;
    textarea.setSelectionRange(SENTINEL.length, SENTINEL.length);
  };
  const timeOf = (event: Event) => event.timeStamp || performance.now();

  const onKeyDown = (event: KeyboardEvent) => {
    lastKey = event.key;
  };

  const onBeforeInput = (event: InputEvent) => {
    if (composing || event.isComposing || event.inputType === 'insertCompositionText') return;
    const at = timeOf(event);
    switch (event.inputType) {
      case 'insertText':
      case 'insertReplacementText':
        event.preventDefault();
        if (event.data) handlers.insert(event.data, at);
        return;
      case 'insertLineBreak':
      case 'insertParagraph':
        event.preventDefault();
        handlers.insert('\n', at);
        return;
      case 'deleteContentBackward':
        event.preventDefault();
        handlers.backspace(at);
        return;
      case 'deleteWordBackward':
      case 'deleteSoftLineBackward':
      case 'deleteHardLineBackward':
        event.preventDefault();
        handlers.deleteWord(at);
        return;
      case 'insertFromPaste':
      case 'insertFromPasteAsQuotation':
      case 'insertFromDrop':
      case 'insertFromYank':
        event.preventDefault();
        handlers.refusePaste();
        return;
      case 'insertFromComposition':
        // Safari sends the finished composition twice. compositionend is enough.
        event.preventDefault();
        return;
      default:
        // Undo, formatting, forward delete: nothing here for them to change.
        event.preventDefault();
    }
  };

  /** Browsers that could not cancel `beforeinput` end up here. */
  const onInput = (event: Event) => {
    if (composing || (event as InputEvent).isComposing) return;
    const { value } = textarea;
    if (value.length < SENTINEL.length) handlers.backspace(timeOf(event));
    else if (value !== SENTINEL) handlers.insert(value.replace(SENTINEL, ''), timeOf(event));
    reset();
  };

  const passOnTyping = (text: string, at: number) => {
    const next = Array.from(text);
    const done = committed ?? [];
    let same = 0;
    while (same < done.length && same < next.length && done[same] === next[same]) same += 1;
    for (let i = done.length; i > same; i -= 1) handlers.backspace(at);
    const added = next.slice(same).join('');
    if (added) handlers.insert(added, at);
    committed = next;
  };

  const onCompositionStart = () => {
    composing = true;
    // Android reports "Unidentified" for every key and composes whole words.
    // Waiting for the end of the word would feel broken, so pass letters on.
    committed = lastKey === 'Unidentified' ? [] : null;
  };
  const onCompositionUpdate = (event: CompositionEvent) => {
    if (committed && PLAIN_TEXT.test(event.data)) passOnTyping(event.data, timeOf(event));
    else handlers.compose(event.data || null);
  };
  const onCompositionEnd = (event: CompositionEvent) => {
    composing = false;
    handlers.compose(null);
    if (committed && PLAIN_TEXT.test(event.data)) passOnTyping(event.data, timeOf(event));
    else if (event.data) handlers.insert(event.data, timeOf(event));
    committed = null;
    reset();
  };

  const refuse = (event: Event) => {
    event.preventDefault();
    handlers.refusePaste();
  };

  reset();
  textarea.addEventListener('keydown', onKeyDown);
  textarea.addEventListener('beforeinput', onBeforeInput);
  textarea.addEventListener('input', onInput);
  textarea.addEventListener('compositionstart', onCompositionStart);
  textarea.addEventListener('compositionupdate', onCompositionUpdate);
  textarea.addEventListener('compositionend', onCompositionEnd);
  textarea.addEventListener('paste', refuse);
  textarea.addEventListener('drop', refuse);
  return () => {
    textarea.removeEventListener('keydown', onKeyDown);
    textarea.removeEventListener('beforeinput', onBeforeInput);
    textarea.removeEventListener('input', onInput);
    textarea.removeEventListener('compositionstart', onCompositionStart);
    textarea.removeEventListener('compositionupdate', onCompositionUpdate);
    textarea.removeEventListener('compositionend', onCompositionEnd);
    textarea.removeEventListener('paste', refuse);
    textarea.removeEventListener('drop', refuse);
  };
}
