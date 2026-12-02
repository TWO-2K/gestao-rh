"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function useUrlFilter() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function setParam(
    key: string,
    value: string | null,
    options?: { clearValues?: string[]; resetKeys?: string[] },
  ) {
    const params = new URLSearchParams(searchParams.toString());
    if (value && !(options?.clearValues ?? []).includes(value)) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    for (const resetKey of options?.resetKeys ?? []) {
      if (resetKey !== key) params.delete(resetKey);
    }
    router.push(`${pathname}?${params.toString()}`);
  }

  function clearParams(keys: string[]) {
    const params = new URLSearchParams(searchParams.toString());
    for (const key of keys) params.delete(key);
    router.push(`${pathname}?${params.toString()}`);
  }

  return { searchParams, setParam, clearParams };
}
