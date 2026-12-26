import { useEffect, useState } from "react";
import { Building2, ExternalLink, Search, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import API_BASE_URL from "@/config/api";

interface Club {
  _id: string;
  name: string;
  description?: string;
  members?: number;
  portalUrl?: string;
}

export default function Clubs() {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`${API_BASE_URL}/clubs`)
      .then((res) => {
        if (!res.ok) throw new Error("Could not load clubs");
        return res.json();
      })
      .then((data: Club[]) => {
        setClubs(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Could not load clubs");
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = clubs.filter(
    (club) =>
      club.name.toLowerCase().includes(search.toLowerCase()) ||
      (club.description || "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <AppShell
      breadcrumb={["Clubs"]}
      hero={
        <div className="rounded-2xl border border-border bg-white p-6 shadow-sm flex items-start gap-4">
          <div className="h-12 w-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Building2 className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-foreground">Campus Clubs</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Explore official student clubs and technical associations at Thiagarajar College of Engineering.
            </p>
          </div>
        </div>
      }
    >
      <div className="relative max-w-md">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search clubs..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-10 bg-white rounded-xl"
        />
      </div>

      {loading ? (
        <Card className="p-8 text-center text-muted-foreground bg-white">
          Loading clubs...
        </Card>
      ) : error ? (
        <Card className="p-8 text-center text-destructive bg-white border-destructive/30">
          {error}
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground bg-white">
          No clubs found.
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((club) => (
            <Card
              key={club._id}
              className="p-5 bg-white border border-border rounded-2xl shadow-sm hover:shadow-md hover:border-primary/30 transition-all flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <Building2 className="h-5 w-5" />
                </div>
                <h2 className="font-semibold text-base text-foreground">{club.name}</h2>
                {club.description && (
                  <p className="text-sm text-muted-foreground leading-relaxed line-clamp-3">
                    {club.description}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-border/70">
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
                  <Users className="h-3.5 w-3.5 text-primary" />
                  {club.members ?? 0} members
                </span>
                {club.portalUrl && (
                  <Button asChild size="sm" variant="outline" className="h-8 text-xs gap-1">
                    <a href={club.portalUrl} target="_blank" rel="noreferrer">
                      Portal
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
