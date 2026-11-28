"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Card, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Erro não tratado na aplicação:", error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Algo deu errado</CardTitle>
          <CardDescription>
            Ocorreu um erro inesperado ao carregar esta página. Tente novamente ou volte ao
            início.
          </CardDescription>
        </CardHeader>
        <CardFooter className="justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            render={<Link href="/dashboard" />}
            nativeButton={false}
          >
            Voltar ao início
          </Button>
          <Button size="sm" onClick={() => reset()}>
            Tentar novamente
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
