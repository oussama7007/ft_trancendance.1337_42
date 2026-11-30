import { HardDrive } from 'lucide-react';
import { AccountSection } from '../shared/AccountSection';
import type { Language } from '../../types';
import { translations } from '../../translations';
import { ChatStorageManager } from './ChatStorageManager';

interface Props {
    lang: Language;
}

export function ChatStorageSettings({ lang }: Props) {
    return (
        <AccountSection title={translations[lang].chat.storageSettings.title} icon={HardDrive}>
            <ChatStorageManager lang={lang} />
        </AccountSection>
    );
}
