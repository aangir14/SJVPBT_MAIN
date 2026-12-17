import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function AppNotFound() {
  return (
    <div className="mx-auto max-w-md py-16">
      <Card>
        <CardContent className="pt-8 pb-8 text-center space-y-4">
          <FileQuestion className="mx-auto h-10 w-10 text-muted-foreground/70" />
          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-foreground">
              Record not found
            </h1>
            <p className="text-sm text-muted-foreground">
              The site, category, or receipt you requested does not exist or has
              been removed.
            </p>
          </div>
          <Button asChild variant="outline">
            <Link href="/sites">Return to Sites</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
