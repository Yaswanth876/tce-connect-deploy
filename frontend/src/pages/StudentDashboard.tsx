import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Calendar, Users, Award, TrendingUp, MapPin, GraduationCap, Trophy } from "lucide-react";
import { toast } from "sonner";
import API_BASE_URL from "@/config/api";
import { motion, useReducedMotion } from "framer-motion";
import { fadeUp, staggerContainer, listItem, pageTransition } from "@/lib/animations";

export default function StudentDashboard() {
  const navigate = useNavigate();
  const userEmail = localStorage.getItem("tce_user_email");
  const token = localStorage.getItem("tce_token");
  const shouldReduceMotion = useReducedMotion();

  const [registeredEvents, setRegisteredEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Fetch registered events
  useEffect(() => {
    if (!token) return;

    setLoading(true);
    fetch(`${API_BASE_URL}/users/me/events`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
      .then((res) => {
        if (!res.ok) throw new Error("Failed to fetch events");
        return res.json();
      })
      .then((data) => {
        setRegisteredEvents(data);
        setLoading(false);
      })
      .catch((err) => {
        toast.error("Failed to load events", {
          description: err.message || "Please try refreshing the page.",
        });
        setLoading(false);
      });
  }, [token]);

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const cancelled = registeredEvents.filter(event => event.status === 'cancelled');
  const upcomingEvents = registeredEvents.filter(
    (event) => event.status !== 'cancelled' && event.eventDateKey >= today
  );
  const attendedEvents = registeredEvents.filter(
    (event) => event.status !== 'cancelled' && event.eventDateKey < today
  );

  const containerVariants = shouldReduceMotion ? {} : staggerContainer;
  const itemVariants = shouldReduceMotion ? {} : fadeUp;
  const rowVariants = shouldReduceMotion ? {} : listItem;

  return (
    <AppShell
      breadcrumb={["Student", "Dashboard"]}
      hero={
        <div className="rounded-2xl border border-border bg-white p-6 shadow-sm flex items-start gap-4">
          <div className="h-12 w-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-foreground">Student Dashboard</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Welcome back, {userEmail}. Track your registered events, manage team invitations, and explore upcoming campus activities.
            </p>
          </div>
        </div>
      }
    >
      <motion.div
        className="space-y-6"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        {/* Loading State */}
        {loading && (
          <motion.div variants={itemVariants} className="text-center py-4">
            <p className="text-muted-foreground">Loading your dashboard...</p>
          </motion.div>
        )}

        {/* Quick Stats */}
        <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { icon: Calendar, label: "Registered Events", value: registeredEvents.length },
            { icon: TrendingUp, label: "Upcoming Events", value: upcomingEvents.length },
            { icon: Award, label: "Events Attended", value: attendedEvents.length },
          ].map(({ icon: Icon, label, value }) => (
            <Card key={label} className="p-6 bg-white rounded-2xl shadow-sm border-border">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                  <Icon className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{value}</p>
                  <p className="text-sm text-muted-foreground">{label}</p>
                </div>
              </div>
            </Card>
          ))}
        </motion.div>

        {/* Quick Actions */}
        <motion.div variants={itemVariants}>
          <Card className="p-6 bg-white rounded-2xl shadow-sm border-border">
            <h2 className="text-lg font-semibold mb-4">Quick Actions</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <Button
                onClick={() => navigate("/events")}
                className="h-auto py-3.5 justify-start rounded-xl"
                variant="outline"
              >
                <Calendar className="h-4 w-4 mr-2 text-primary" />
                Browse Events
              </Button>
              <Button
                onClick={() => navigate("/leaderboard")}
                className="h-auto py-3.5 justify-start rounded-xl border-primary/30 hover:bg-primary/5"
                variant="outline"
              >
                <Trophy className="h-4 w-4 mr-2 text-primary" />
                Leaderboard
              </Button>
              <Button
                onClick={() => navigate("/clubs")}
                className="h-auto py-3.5 justify-start rounded-xl"
                variant="outline"
              >
                <Award className="h-4 w-4 mr-2 text-primary" />
                Explore Clubs
              </Button>
              <Button
                onClick={() => navigate("/profile")}
                className="h-auto py-3.5 justify-start rounded-xl"
                variant="outline"
              >
                <Users className="h-4 w-4 mr-2 text-primary" />
                View Profile
              </Button>
            </div>
          </Card>
        </motion.div>

        {cancelled.length > 0 && (
          <Card className="space-y-2 border-destructive/40 bg-white rounded-2xl p-6">
            <h2 className="text-lg font-semibold">Cancelled events</h2>
            {cancelled.map(event => (
              <p key={event._id}>{event.title} &middot; {event.eventDateKey} &middot; <strong className="text-destructive">Cancelled</strong></p>
            ))}
          </Card>
        )}

          {/* Upcoming Events */}
          <motion.div variants={itemVariants}>
            <Card className="p-6">
              <h2 className="text-xl font-semibold mb-4">My Upcoming Events</h2>

              {upcomingEvents.length === 0 ? (
                <>
                  <p className="text-muted-foreground">
                    You haven't registered for any upcoming events yet.
                  </p>
                  <Button
                    onClick={() => navigate("/events")}
                    className="mt-4"
                    variant="default"
                  >
                    Explore Events
                  </Button>
                </>
              ) : (
                <motion.div
                  className="space-y-4"
                  variants={containerVariants}
                  initial="hidden"
                  animate="visible"
                >
                  {upcomingEvents.map((event) => (
                    <motion.div
                      key={event._id}
                      variants={rowVariants}
                      className="p-4 border border-border rounded-lg hover:shadow-md transition-shadow cursor-pointer hover:border-primary/40"
                      onClick={() => navigate(`/events/${event._id}`)}
                      whileHover={shouldReduceMotion ? undefined : { x: 4 }}
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <h3 className="font-semibold text-lg mb-2">{event.title}</h3>
                          <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                            {event.description}
                          </p>
                          <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                            <div className="flex items-center gap-1">
                              <Calendar className="h-4 w-4" />
                              {new Date(event.date).toLocaleDateString('en-US', { timeZone: 'Asia/Kolkata',
                                weekday: 'short',
                                year: 'numeric',
                                month: 'short',
                                day: 'numeric',
                              })}
                            </div>
                            {event.venue && (
                              <div className="flex items-center gap-1">
                                <MapPin className="h-4 w-4" />
                                {event.venue}
                              </div>
                            )}
                            <div className="flex items-center gap-1">
                              <Users className="h-4 w-4" />
                              {event.participantCount || 0} registered
                            </div>
                          </div>
                        </div>
                        <div className="ml-4">
                          <span className="px-3 py-1 bg-primary/10 text-primary rounded-full text-xs font-medium">
                            Registered
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </motion.div>
              )}
            </Card>
          </motion.div>

          {/* Past Events */}
          {attendedEvents.length > 0 && (
            <motion.div variants={itemVariants}>
              <Card className="p-6">
                <h2 className="text-xl font-semibold mb-4">Past Events</h2>
                <motion.div
                  className="space-y-4"
                  variants={containerVariants}
                  initial="hidden"
                  animate="visible"
                >
                  {attendedEvents.slice(0, 3).map((event) => (
                    <motion.div
                      key={event._id}
                      variants={rowVariants}
                      className="p-4 border border-border rounded-lg hover:shadow-md transition-shadow cursor-pointer opacity-75 hover:opacity-100"
                      onClick={() => navigate(`/events/${event._id}`)}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <h3 className="font-semibold mb-2">{event.title}</h3>
                          <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                            <div className="flex items-center gap-1">
                              <Calendar className="h-4 w-4" />
                              {event.eventDateKey}
                            </div>
                            {event.venue && (
                              <div className="flex items-center gap-1">
                                <MapPin className="h-4 w-4" />
                                {event.venue}
                              </div>
                            )}
                          </div>
                        </div>
                        <span className="px-3 py-1 bg-gray-100 text-gray-600 rounded-full text-xs font-medium">
                          Attended
                        </span>
                      </div>
                    </motion.div>
                  ))}
                  {attendedEvents.length > 3 && (
                    <Button
                      variant="outline"
                      onClick={() => navigate("/profile")}
                      className="w-full"
                    >
                      View All Past Events ({attendedEvents.length})
                    </Button>
                  )}
                </motion.div>
              </Card>
            </motion.div>
          )}
        </motion.div>
    </AppShell>
  );
}
