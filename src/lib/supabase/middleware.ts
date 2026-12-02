import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const SESSAO_COOKIE = "sessao-iniciada-em";
const SESSAO_MAX_IDADE_MS = 7 * 24 * 60 * 60 * 1000;

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          supabaseResponse = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            supabaseResponse.cookies.set(name, value, options);
          }
        },
      },
    }
  );

  const { data, error } = await supabase.auth.getClaims();

  const isAuthRoute = request.nextUrl.pathname.startsWith("/login");
  // Falha de rede/transitória ao tentar renovar o token: não é uma sessão
  // inválida, só não deu pra confirmar agora. Deixa passar e tenta de novo
  // na próxima navegação, em vez de forçar logout por um problema pontual.
  const erroTransitorio = error?.name === "AuthRetryableFetchError";

  if (!data?.claims && !isAuthRoute) {
    if (erroTransitorio) {
      return supabaseResponse;
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("motivo", "sessao-expirada");
    return NextResponse.redirect(url);
  }

  if (data?.claims && isAuthRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  if (data?.claims && !isAuthRoute) {
    const sessaoIniciadaEm = request.cookies.get(SESSAO_COOKIE)?.value;
    const idade = sessaoIniciadaEm ? Date.now() - Number(sessaoIniciadaEm) : NaN;

    if (Number.isFinite(idade) && idade > SESSAO_MAX_IDADE_MS) {
      await supabase.auth.signOut();

      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("motivo", "sessao-expirada");
      const redirectResponse = NextResponse.redirect(url);
      for (const cookie of supabaseResponse.cookies.getAll()) {
        redirectResponse.cookies.set(cookie);
      }
      redirectResponse.cookies.delete(SESSAO_COOKIE);
      return redirectResponse;
    }

    if (!sessaoIniciadaEm) {
      supabaseResponse.cookies.set(SESSAO_COOKIE, String(Date.now()), {
        path: "/",
        maxAge: SESSAO_MAX_IDADE_MS / 1000,
      });
    }
  }

  return supabaseResponse;
}
