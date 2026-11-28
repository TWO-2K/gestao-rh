import Link from "next/link";
import { Card, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Página não encontrada</CardTitle>
          <CardDescription>A página que você está procurando não existe.</CardDescription>
        </CardHeader>
        <CardFooter className="justify-end">
          <Button size="sm" render={<Link href="/dashboard" />} nativeButton={false}>
            Voltar ao início
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
