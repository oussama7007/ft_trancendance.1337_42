import { useCallback, useEffect, useState } from 'react';
import { FileText, Image, Mic, Trash2, Video } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import ConfirmDialog from '../chat/ConfirmDialog';
import type { Language } from '../../types';
import { translations } from '../../translations';
import { chatService } from '../../services/chatService';
import type { AttachmentKind, ChatStorage, StorageFile } from '../../services/chatService';
import { fmt, formatBytes, getLocale } from '../chat/chatUtils';
import { chatError, type ChatErrorMessage } from '../chat/chatErrorFormatter';
import { useVisibleItemsLimit } from '../../hooks/useVisibleItemsLimit';

interface Props {
    lang: Language;
    /** Called every time the usage is loaded or changes. */
    onStorageChange?: (storage: ChatStorage) => void;
}

const KIND_ICONS: Record<AttachmentKind, LucideIcon> = {
    image: Image,
    video: Video,
    audio: Mic,
    file: FileText,
};

const KINDS: AttachmentKind[] = ['video', 'image', 'audio', 'file'];

// Shows how much of the chat storage quota the user has used and lets them free space.
// Removing a file only removes it for this user ("delete for me"): the other person keeps it,
// and the server deletes the file once both people have removed it.
export function ChatStorageManager({ lang, onStorageChange }: Props) {
    const t = translations[lang].chat.storageSettings;
    const tChat = translations[lang].chat;
    const [storage, setStorage] = useState<ChatStorage | null>(null);
    const [error, setError] = useState<ChatErrorMessage | null>(null);
    const [toRemove, setToRemove] = useState<StorageFile | null>(null);
    const [removingId, setRemovingId] = useState<number | null>(null);
    const filesRef = useVisibleItemsLimit<HTMLUListElement>(4);

    const load = useCallback(() => {
        chatService
            .getStorage()
            .then((data) => {
                setStorage(data);
                setError(null);
                onStorageChange?.(data);
            })
            .catch((err) => setError(() => chatError(err, 'loadError')));
    }, [onStorageChange]);

    useEffect(() => {
        load();
    }, [load]);

    async function removeFile(file: StorageFile) {
        setToRemove(null);
        setRemovingId(file.messageId);
        try {
            await chatService.hideMessage(file.messageId);
            load();
        } catch (err) {
            setError(() => chatError(err, 'sendError'));
        } finally {
            setRemovingId(null);
        }
    }

    const percent = storage ? Math.min(100, Math.round((storage.used / storage.limit) * 100)) : 0;
    const barColor = percent >= 90 ? 'bg-red-500' : percent >= 70 ? 'bg-amber-500' : 'bg-irent-accent';
    const dateFormat = new Intl.DateTimeFormat(getLocale(lang), { day: 'numeric', month: 'short', year: 'numeric' });

    return (
        <>
            {error && (
                <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
                    {error(lang)}
                </p>
            )}

            {!storage && !error && <p className="mt-4 text-sm text-irent-muted">…</p>}

            {storage && (
                <>
                    <div className="mt-4">
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                            <span className="font-semibold text-irent-primary">
                                {fmt(t.used, { used: formatBytes(storage.used, lang), limit: formatBytes(storage.limit, lang) })}
                            </span>
                            <span className="tabular-nums text-irent-muted">{percent}%</span>
                        </div>
                        <div
                            role="progressbar"
                            aria-label={t.title}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={percent}
                            className="mt-2 h-2.5 overflow-hidden rounded-full bg-gray-200"
                        >
                            <div className={`h-full rounded-full ${barColor}`} style={{ width: `${percent}%` }} />
                        </div>
                        <p className="mt-2 text-xs leading-5 text-irent-muted">{t.help}</p>
                    </div>

                    <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {KINDS.map((kind) => {
                            const Icon = KIND_ICONS[kind];
                            const usage = storage.byKind[kind];
                            return (
                                <li key={kind} className="flex items-center gap-2 rounded-xl bg-gray-50 p-3">
                                    <Icon size={18} className="shrink-0 text-irent-accent" aria-hidden="true" />
                                    <span className="min-w-0">
                                        <span className="block text-xs font-semibold text-irent-primary">{t.kinds[kind]}</span>
                                        <span className="block text-xs tabular-nums text-irent-muted">
                                            {formatBytes(usage.size, lang)} · {usage.count}
                                        </span>
                                    </span>
                                </li>
                            );
                        })}
                    </ul>

                    <h3 className="mt-5 text-sm font-semibold text-irent-primary">{t.largestFiles}</h3>
                    {storage.files.length === 0 ? (
                        <p className="mt-2 text-sm text-irent-muted">{t.empty}</p>
                    ) : (
                        <ul ref={filesRef} className="mt-2 divide-y divide-gray-100 overflow-y-auto overscroll-contain pe-1">
                            {storage.files.map((file) => {
                                const Icon = KIND_ICONS[file.type] ?? FileText;
                                const peer = file.peerName ?? tChat.conversation;
                                return (
                                    <li key={file.messageId} className="flex items-center gap-3 py-2.5">
                                        <Icon size={20} className="shrink-0 text-irent-muted" aria-hidden="true" />
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-start text-sm font-semibold text-irent-primary">
                                                <bdi>{file.name}</bdi>
                                            </span>
                                            <span className="block truncate text-xs text-irent-muted">
                                                {formatBytes(file.size, lang)} ·{' '}
                                                {fmt(file.isMine ? t.sentTo : t.receivedFrom, { name: peer })} ·{' '}
                                                {dateFormat.format(new Date(file.createdAt))}
                                            </span>
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setToRemove(file)}
                                            disabled={removingId === file.messageId}
                                            aria-label={fmt(t.deleteFile, { name: file.name })}
                                            title={fmt(t.deleteFile, { name: file.name })}
                                            className="shrink-0 rounded-lg p-2 text-irent-muted transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </>
            )}

            {toRemove && (
                <ConfirmDialog
                    title={t.confirmTitle}
                    description={fmt(t.confirmText, { name: toRemove.name, size: formatBytes(toRemove.size, lang) })}
                    actions={[{ label: t.remove, tone: 'danger', onSelect: () => void removeFile(toRemove) }]}
                    cancelLabel={tChat.cancel}
                    onCancel={() => setToRemove(null)}
                />
            )}
        </>
    );
}
