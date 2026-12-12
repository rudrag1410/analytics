/** Small, failure-tolerant wrappers over cookies and Web Storage (Safari private mode, etc.). */

export function readCookie(name: string): string | null {
  for (const part of document.cookie.split('; ')) {
    if (part.startsWith(`${name}=`)) return part.slice(name.length + 1);
  }
  return null;
}

export function cookieNames(): string[] {
  return document.cookie
    .split('; ')
    .map((c) => c.split('=')[0] ?? '')
    .filter(Boolean);
}

export function writeCookie(name: string, value: string, maxAgeDays: number): void {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${name}=${value}; Path=/; Max-Age=${Math.round(maxAgeDays * 86400)}; SameSite=Lax${secure}`;
}

/** Delete a cookie on this host and on every parent domain (GA sets `_ga` on the site domain). */
export function deleteCookie(name: string): void {
  const labels = location.hostname.split('.');
  const domains: (string | null)[] = [null];
  for (let i = 0; i < labels.length - 1; i++) {
    const d = labels.slice(i).join('.');
    domains.push(d, `.${d}`);
  }
  for (const domain of domains) {
    document.cookie = `${name}=; Path=/; Max-Age=0${domain ? `; Domain=${domain}` : ''}`;
  }
}

function webStorage(kind: 'localStorage' | 'sessionStorage') {
  const get = (): Storage | null => {
    try {
      return window[kind];
    } catch {
      return null;
    }
  };
  return {
    get(key: string): string | null {
      try {
        return get()?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    set(key: string, value: string): void {
      try {
        get()?.setItem(key, value);
      } catch {
        // storage full or blocked: analytics state just won't persist
      }
    },
    remove(key: string): void {
      try {
        get()?.removeItem(key);
      } catch {
        // ignore
      }
    },
    keys(): string[] {
      try {
        const s = get();
        return s ? Array.from({ length: s.length }, (_, i) => s.key(i) ?? '') : [];
      } catch {
        return [];
      }
    },
  };
}

export const local = webStorage('localStorage');
export const session = webStorage('sessionStorage');
