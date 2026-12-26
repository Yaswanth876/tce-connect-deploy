import ParticipationFields from '@/components/ParticipationFields';
import { useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import { Search, Calendar, SearchX, X, Sparkles, PlusCircle, Filter } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EventCard } from "@/components/EventCard";
import { BottomNav } from "@/components/BottomNav";
import { Navbar } from "@/components/Navbar";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import API_BASE_URL from "@/config/api";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { fadeUp, fadeIn, staggerContainer, listItem, scaleIn } from "@/lib/animations";

const filters = ["All", "Technical"];

const Events = () => {
  const navigate = useNavigate();
  const [selectedFilter, setSelectedFilter] = useState("All");
  const [selectedClub, setSelectedClub] = useState("");
  const [sortByClub, setSortByClub] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    setLoading(true);
    setError("");
    fetch(`${API_BASE_URL}/events`)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP error! status: ${res.status}`);
        }
        return res.json();
      })
      .then((data) => {
        // Format dates for display and map _id to id
        const formattedEvents = data.map((event: any) => ({
          ...event,
          club: event.club?.trim() || "",
          id: event._id, // Map MongoDB _id to id for EventCard
          date: event.date ? new Date(event.date).toLocaleDateString('en-US', { timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: 'short',
            day: 'numeric'
          }) : 'TBA'
        }));
        setEvents(formattedEvents);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Error fetching events:", err);
        setError("Failed to load events. Please check if the backend is running.");
        setLoading(false);
      });
  }, []);

  const clubs = [...new Set<string>(events.map(event => event.club).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
  const clubEvents = selectedClub ? events.filter(event => event.club === selectedClub) : events;
  const filteredEvents = clubEvents.filter((event) => {
    const matchesFilter =
      selectedFilter === "All" ||
      event.type?.toLowerCase() === selectedFilter.toLowerCase();
    const matchesSearch =
      event.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      event.department?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      event.venue?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFilter && matchesSearch;
  });
  if (sortByClub) {
    filteredEvents.sort((a, b) => {
      if (!a.club || !b.club) return Number(!a.club) - Number(!b.club);
      return a.club.localeCompare(b.club, "en", { sensitivity: "base" });
    });
  }

  const userRole = localStorage.getItem("tce_user_role");

  // Summary counts for filter chips
  const getFilterCount = (cat: string) => {
    if (cat === "All") return clubEvents.length;
    return clubEvents.filter(e => e.type?.toLowerCase() === cat.toLowerCase()).length;
  };

  const containerVariants = shouldReduceMotion ? {} : staggerContainer;
  const itemVariants = shouldReduceMotion ? {} : scaleIn;

  return (
    <div className="flex flex-col min-h-screen bg-background page-transition">
      <Navbar />

      <main className="flex-1 pb-24 lg:pb-12">
        {/* Sticky Control Bar & Hero */}
        <header className="bg-card/95 backdrop-blur-md border-b border-border sticky top-0 z-20 shadow-sm transition-all">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 space-y-4">
            {/* Title & Metadata Row */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-foreground flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Calendar className="h-5 w-5 text-primary" />
                  </div>
                  <span><span className="text-primary font-extrabold">TCE</span> Events</span>
                </h1>
                <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                  Discover workshops, hackathons, and cultural fests across campus
                </p>
              </div>

              {!loading && !error && (
                <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground self-start sm:self-auto bg-muted/60 px-2.5 py-1 rounded-full border border-border/60">
                  <Sparkles className="w-3.5 h-3.5 text-accent" />
                  <span>
                    Showing <strong className="text-foreground">{filteredEvents.length}</strong> of {events.length} events
                  </span>
                </div>
              )}
            </div>

            {/* Search Input & Filter Group */}
            <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 sm:items-center">
              {/* Search Bar */}
              <div className="relative sm:flex-[1_1_18rem]">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by title, department, or venue..."
                  className="pl-10 pr-9 h-10 bg-background/80 border-border hover:border-primary/40 focus:border-primary transition-colors text-sm rounded-xl"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <AnimatePresence>
                  {searchQuery && (
                    <motion.button
                      initial={shouldReduceMotion ? {} : { opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={shouldReduceMotion ? {} : { opacity: 0, scale: 0.8 }}
                      transition={{ duration: 0.15 }}
                      onClick={() => setSearchQuery("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded-full hover:bg-muted"
                      aria-label="Clear search"
                    >
                      <X className="h-4 w-4" />
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>

              <div className="flex gap-2 min-w-0">
                <select aria-label="Filter by club" value={selectedClub}
                  onChange={e => setSelectedClub(e.target.value)}
                  className="min-w-0 flex-1 sm:w-56 h-10 rounded-xl border bg-background px-3 text-sm">
                  <option value="">All clubs</option>
                  {clubs.map(club => <option key={club} value={club}>{club}</option>)}
                </select>
                <button type="button" aria-pressed={sortByClub} onClick={() => setSortByClub(value => !value)}
                  className="shrink-0 rounded-xl border px-3 text-sm font-medium hover:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground">
                  Club A–Z
                </button>
              </div>

              {/* Filter Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-hide shrink-0">
                {filters.map((filter) => {
                  const isSelected = selectedFilter === filter;
                  const count = !loading ? getFilterCount(filter) : null;
                  return (
                    <motion.button
                      key={filter}
                      onClick={() => setSelectedFilter(filter)}
                      className={cn(
                        "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all duration-200 border-2",
                        isSelected
                          ? "bg-primary text-primary-foreground border-primary shadow-sm"
                          : "bg-white text-foreground/80 border-border hover:border-primary hover:text-primary"
                      )}
                      whileHover={shouldReduceMotion ? undefined : { scale: 1.04 }}
                      whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    >
                      <span>{filter}</span>
                      {count !== null && count > 0 && (
                        <span
                          className={cn(
                            "px-1.5 py-0.2 rounded-full text-[10px] font-bold leading-tight",
                            isSelected
                              ? "bg-primary-foreground/20 text-primary-foreground"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          {count}
                        </span>
                      )}
                    </motion.button>
                  );
                })}
              </div>
            </div>
          </div>
        </header>

        {/* Content Area */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
          {/* Loading Skeleton State */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <Card key={n} className="p-5 space-y-4 rounded-2xl animate-pulse border-border/60 bg-card">
                  <div className="h-2 w-full bg-muted/80 rounded" />
                  <div className="flex justify-between items-center">
                    <div className="h-5 w-20 bg-muted rounded-full" />
                    <div className="h-4 w-16 bg-muted/60 rounded" />
                  </div>
                  <div className="h-6 w-3/4 bg-muted/80 rounded" />
                  <div className="space-y-2 pt-2">
                    <div className="h-4 w-1/2 bg-muted/50 rounded" />
                    <div className="h-4 w-2/3 bg-muted/50 rounded" />
                  </div>
                  <div className="pt-4 border-t border-border/60 flex justify-between items-center">
                    <div className="h-4 w-20 bg-muted/40 rounded" />
                    <div className="h-8 w-20 bg-muted rounded-lg" />
                  </div>
                </Card>
              ))}
            </div>
          ) : error ? (
            /* Error State */
            <motion.div
              variants={shouldReduceMotion ? {} : scaleIn}
              initial="hidden"
              animate="visible"
              className="max-w-md mx-auto my-12 text-center p-8 bg-destructive/5 border border-destructive/20 rounded-2xl"
            >
              <SearchX className="h-12 w-12 mx-auto mb-3 text-destructive/80" />
              <h3 className="text-base font-semibold text-destructive">Unable to Load Events</h3>
              <p className="text-xs text-muted-foreground mt-1.5">{error}</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4 border-destructive/30 text-destructive hover:bg-destructive/10"
                onClick={() => window.location.reload()}
              >
                Try Again
              </Button>
            </motion.div>
          ) : filteredEvents.length > 0 ? (
            /* Events Grid with stagger */
            <motion.div
              key={`${selectedFilter}-${searchQuery}`}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
              variants={containerVariants}
              initial="hidden"
              animate="visible"
            >
              {filteredEvents.map((event, index) => (
                <motion.div
                  key={event.id || event._id || index}
                  variants={itemVariants}
                >
                  <EventCard {...event} />
                </motion.div>
              ))}
            </motion.div>
          ) : (
            /* Empty State */
            <motion.div
              variants={shouldReduceMotion ? {} : scaleIn}
              initial="hidden"
              animate="visible"
              className="max-w-md mx-auto my-16 text-center p-8 bg-card border border-border/80 rounded-2xl shadow-sm"
            >
              <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-primary/10 flex items-center justify-center">
                <SearchX className="h-7 w-7 text-primary" />
              </div>
              <h3 className="text-base font-semibold text-foreground">No events found</h3>
              <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                {selectedClub ? `No events from ${selectedClub} match these filters.` : searchQuery
                  ? `No events matching "${searchQuery}". Try a different keyword or category.`
                  : `No ${selectedFilter.toLowerCase()} events scheduled right now. Check back soon!`}
              </p>
              {(searchQuery || selectedClub || selectedFilter !== "All") && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4 text-xs font-semibold rounded-xl border-border hover:bg-muted"
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedFilter("All");
                    setSelectedClub("");
                    setSortByClub(false);
                  }}
                >
                  Reset Filters
                </Button>
              )}
            </motion.div>
          )}

          {/* Organizer Create Event Section */}
          {userRole === "organizer" && (
            <motion.div
              variants={shouldReduceMotion ? {} : fadeUp}
              initial="hidden"
              animate="visible"
            >
              <Card className="p-6 border border-border/90 rounded-2xl shadow-sm bg-card">
                <div className="flex items-center gap-2.5 mb-5 pb-3 border-b border-border/70">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                    <PlusCircle className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-foreground">Create New Event</h2>
                    <p className="text-xs text-muted-foreground">Publish a new college event for students</p>
                  </div>
                </div>
                <EventForm onCreated={createdId => navigate("/organizer-dashboard", { state: { createdId } })} />
              </Card>
            </motion.div>
          )}
        </div>
      </main>

      <BottomNav />
    </div>
  );
};

function EventForm({ onCreated }: { onCreated: (id: string) => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState("");
  const [venue, setVenue] = useState("");
  const [club, setClub] = useState(() => localStorage.getItem("tce_user_club") || "");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const token = localStorage.getItem("tce_token");

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_BASE_URL}/events`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ title, description, date, venue, club, ...Object.fromEntries(new FormData(e.currentTarget)) })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Event creation failed");
      setIsLoading(false);
      setTitle(""); setDescription(""); setDate(""); setVenue("");
      onCreated(data._id);
    } catch (err: any) {
      setError(err.message);
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-w-2xl">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-foreground">Event Title</label>
          <Input
            placeholder="e.g. AI Hackathon 2026"
            value={title}
            onChange={e => setTitle(e.target.value)}
            required
            className="rounded-xl"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-foreground">Date</label>
          <Input
            type="date"
            value={date}
            onChange={e => setDate(e.target.value)}
            required
            className="rounded-xl"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-foreground">Venue</label>
          <Input
            placeholder="e.g. Mech Seminar Hall / CSE Lab 3"
            value={venue}
            onChange={e => setVenue(e.target.value)}
            required
            className="rounded-xl"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-foreground">Club / Organization</label>
          <Input
            placeholder="e.g. AI Consortium"
            value={club}
            onChange={e => setClub(e.target.value)}
            className="rounded-xl"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-foreground">Description</label>
        <Input
          placeholder="Brief details about schedule, eligibility, and perks"
          value={description}
          onChange={e => setDescription(e.target.value)}
          required
          className="rounded-xl"
        />
      </div>

      <ParticipationFields />
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="p-3 text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-xl"
          >
            {error}
          </motion.div>
        )}
      </AnimatePresence>

      <Button type="submit" disabled={isLoading} className="rounded-xl font-semibold px-6">
        {isLoading ? "Creating..." : "Publish Event"}
      </Button>
    </form>
  );
}

export default Events;
