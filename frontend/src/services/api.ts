import { API_URL } from '../config';

export interface ApiResult<T> {
    ok: boolean;
    // The HTTP status. The auth routes answer 200 with { ok: false, status } for a
    // user mistake, so that status is used. 0 means the server could not be reached.
    status: number;
    code: string;
    message: string;
    data: T;
}

// Every request to the backend goes through here. It never throws:
// the caller reads result.ok and decides what to show.
export async function api<T = unknown>(
    path: string,
    method = 'GET',
    body?: object,
): Promise<ApiResult<T>> {
    try {
        const isForm = body instanceof FormData;
        const response = await fetch(`${API_URL}${path}`, {
            method,
            credentials: 'include',
            headers: body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
            body: isForm ? body : body && JSON.stringify(body),
        });
        const data = await response.json().catch(() => ({}));
        const failed = !response.ok || data?.ok === false;
        const message = Array.isArray(data?.message) ? data.message.join(', ') : data?.message;

        return {
            ok: !failed,
            status: data?.ok === false ? Number(data.status) : response.status,
            code: failed && typeof data?.code === 'string' ? data.code : '',
            message: failed && typeof message === 'string' ? message : '',
            data,
        };
    } catch {
        return { ok: false, status: 0, code: '', message: '', data: {} as T };
    }
}
