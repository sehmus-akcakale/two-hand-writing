import type { Metadata } from 'next';
import Link from 'next/link';
import { MessagePage } from '../components/message-page.tsx';
import buttons from '../components/button.module.css';

export const metadata: Metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <MessagePage title="There is no page here">
      <p>The address may be old or have a typing mistake in it.</p>
      <p>
        <Link href="/learn" className={buttons.primary}>
          See all lessons
        </Link>
      </p>
    </MessagePage>
  );
}
