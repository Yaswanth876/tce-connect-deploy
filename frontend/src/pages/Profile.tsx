import { useState, useEffect } from "react";
import { Calendar, LogOut, GraduationCap, Mail, Landmark, Users, Hash, BadgeCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BottomNav } from "@/components/BottomNav";
import { Navbar } from "@/components/Navbar";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import API_BASE_URL from "@/config/api";
import { motion, useReducedMotion } from "framer-motion";
import { fadeUp, staggerContainer, listItem, pageTransition } from "@/lib/animations";

const Profile = () => {
  const [user, setUser] = useState<any>(null);
  const [registeredEvents, setRegisteredEvents] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    const token = localStorage.getItem("tce_token");
    if (!token) {
      setIsLoading(false);
      return;
    }
    const controller = new AbortController();
    const load = async (path: string) => {
      const response = await fetch(API_BASE_URL + path, {
        headers: { Authorization: "Bearer " + token },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("Request failed");
      return response.json();
    };
    async function loadProfile() {
      let message = "Failed to load profile";
      try {
        const profile = await load("/users/me");
        setUser(profile);
        if (profile.role === "student") {
          message = "Failed to load events";
          setRegisteredEvents(await load("/users/me/events"));
        }
      } catch {
        if (!controller.signal.aborted) toast.error(message);
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }
    loadProfile();
    return () => controller.abort();
  }, []);

  if (isLoading) return <div className="p-8 text-center">Loading...</div>;
  if (!user) return <div className="p-8 text-center">Not logged in</div>;

  const containerVariants = shouldReduceMotion ? {} : staggerContainer;
  const itemVariants = shouldReduceMotion ? {} : fadeUp;
  const rowVariants = shouldReduceMotion ? {} : listItem;

  const initials = user.name.trim().split(/\s+/).slice(0, 2).map((word: string) => word[0]).join("").toUpperCase();
  const cards = [
    { label: "Email", value: user.email, icon: Mail },
    { label: "Club", value: user.role !== "organizer" && user.clubName, icon: Users },
    { label: "Department", value: user.department, icon: Landmark },
    { label: "Year", value: user.year && user.year + " Year", icon: GraduationCap },
    { label: "Register Number", value: user.registerNumber, icon: Hash },
    { label: "Campus", value: "TCE Madurai", icon: BadgeCheck },
  ].filter(card => card.value);

  return (
    <motion.div
      className="flex flex-col min-h-screen bg-background"
      variants={shouldReduceMotion ? {} : pageTransition}
      initial="hidden"
      animate="visible"
    >
      <Navbar />
      <div className="flex-1 pb-20 lg:pb-0">
        <motion.div
          className="max-w-5xl mx-auto px-5 sm:px-8 py-8 lg:py-12 space-y-6"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          <motion.header variants={itemVariants}
            className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-[#480d20] text-white p-6 sm:p-10 flex flex-col sm:flex-row sm:items-center gap-5 shadow-lg">
            <div aria-hidden="true" className="absolute -z-10 -right-16 -top-32 h-80 w-80 rounded-full border-[36px] border-white/5 ring-[36px] ring-white/5" />
            <div aria-hidden="true" className="grid place-items-center h-20 w-20 shrink-0 rounded-2xl bg-amber-100 text-red-950 text-3xl font-bold shadow-md">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-widest font-semibold text-amber-200">
                {user.role === "organizer" ? "Event organizer" : user.role}
              </p>
              <h1 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight break-words">{user.name}</h1>
            </div>
          </motion.header>

          <motion.section variants={itemVariants} aria-label="Profile Information"
            className="grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))]">
            {cards.map(({ label, value, icon: Icon }) => (
              <Card key={label} className="min-w-0 rounded-2xl p-5 border-primary/10 shadow-sm">
                <h2 className="flex items-center gap-3 text-sm font-medium text-muted-foreground">
                  <span className="rounded-xl p-2 bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
                  {label}
                </h2>
                <p className="mt-3 font-semibold [overflow-wrap:anywhere]">{value}</p>
              </Card>
            ))}
          </motion.section>

          {user.role === "student" && (
            <motion.section variants={itemVariants}>
              <Card className="p-6">
                <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
                  <Calendar className="h-5 w-5" />
                  My Registered Events
                </h2>
                {registeredEvents.length > 0 ? (
                  <motion.div
                    className="space-y-3"
                    variants={containerVariants}
                    initial="hidden"
                    animate="visible"
                  >
                    {registeredEvents.map((event) => (
                      <motion.div
                        key={event._id}
                        variants={rowVariants}
                        className="border rounded-lg p-4 hover:shadow-md transition-shadow cursor-pointer hover:border-primary/40"
                        onClick={() => event.status !== 'cancelled' && navigate(`/events/${event._id}`)}
                        whileHover={shouldReduceMotion ? undefined : { x: 4 }}
                        transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      >
                        <h3 className="font-semibold">{event.title} {event.status === 'cancelled' && <span className="text-destructive">Cancelled</span>}</h3>
                        <p className="text-sm text-muted-foreground">
                          {new Date(event.date).toLocaleDateString('en-US', { timeZone: 'Asia/Kolkata',
                            weekday: 'long',
                            year: 'numeric',
                            month: 'long',
                            day: 'numeric',
                          })}
                        </p>
                        {event.description && (
                          <p className="text-sm text-muted-foreground mt-1">
                            {event.description.substring(0, 100)}...
                          </p>
                        )}
                      </motion.div>
                    ))}
                  </motion.div>
                ) : (
                  <p className="text-muted-foreground text-center py-4">
                    You haven't registered for any events yet.
                  </p>
                )}
              </Card>
            </motion.section>
          )}

          {/* Logout */}
          <motion.div variants={itemVariants}>
            <Button
              variant="outline"
              className="w-full sm:w-auto rounded-xl text-primary"
              onClick={() => {
                // simple client-side logout
                localStorage.removeItem('tce_isAuthenticated');
                localStorage.removeItem('tce_user_email');
                localStorage.removeItem('tce_token');
                localStorage.removeItem('tce_user_id');
                window.location.href = '/';
              }}
            >
              <LogOut className="h-4 w-4 mr-2" />
              Logout
            </Button>
          </motion.div>
        </motion.div>

        <BottomNav />
      </div>
    </motion.div>
  );
};

export default Profile;
