import { useState, useEffect } from "react";
import { Calendar, LogOut, GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BottomNav } from "@/components/BottomNav";
import { Navbar } from "@/components/Navbar";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import API_BASE_URL from "@/config/api";
import { motion, useReducedMotion } from "framer-motion";
import { fadeUp, fadeIn, staggerContainer, listItem, pageTransition } from "@/lib/animations";

const Profile = () => {
  const [user, setUser] = useState<any>(null);
  const [registeredEvents, setRegisteredEvents] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    const token = localStorage.getItem("tce_token");
    if (!token) return;
    setIsLoading(true);
    
    // Fetch user profile
    fetch(`${API_BASE_URL}/users/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        setUser(data);
      })
      .catch(() => {
        toast.error("Failed to load profile", {
          description: "Please try refreshing the page.",
        });
      });
    
    // Fetch registered events
    fetch(`${API_BASE_URL}/users/me/events`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        setRegisteredEvents(data);
        setIsLoading(false);
      })
      .catch(() => {
        toast.error("Failed to load events", {
          description: "Please try refreshing the page.",
        });
        setIsLoading(false);
      });
  }, []);

  if (isLoading) return <div className="p-8 text-center">Loading...</div>;
  if (!user) return <div className="p-8 text-center">Not logged in</div>;

  const containerVariants = shouldReduceMotion ? {} : staggerContainer;
  const itemVariants = shouldReduceMotion ? {} : fadeUp;
  const rowVariants = shouldReduceMotion ? {} : listItem;

  return (
    <motion.div
      className="flex flex-col min-h-screen bg-background"
      variants={shouldReduceMotion ? {} : pageTransition}
      initial="hidden"
      animate="visible"
    >
      <Navbar />
      <div className="flex-1 pb-20 lg:pb-0">
        {/* Header with TCE gradient and animation */}
        <motion.header
          variants={shouldReduceMotion ? {} : fadeIn}
          initial="hidden"
          animate="visible"
          className="bg-gradient-to-r from-primary via-primary-dark to-primary text-primary-foreground p-6 lg:p-8"
        >
          <div className="max-w-5xl mx-auto text-center space-y-4">
            <motion.div
              className="w-24 h-24 rounded-full bg-gradient-to-br from-accent to-accent/80 mx-auto flex items-center justify-center shadow-lg"
              initial={shouldReduceMotion ? {} : { scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.1, type: "spring", stiffness: 260, damping: 22 }}
            >
              <GraduationCap className="h-12 w-12 text-primary-foreground" />
            </motion.div>
            <motion.div
              initial={shouldReduceMotion ? {} : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.3 }}
            >
              <h1 className="text-xl font-bold">{user.name}</h1>
              {user.department && (
                <p className="text-sm opacity-90">{user.department}</p>
              )}
              {user.year && user.registerNumber && (
                <p className="text-xs opacity-75 mt-1">
                  {user.year} Year | Roll No: {user.registerNumber} | TCE Madurai
                </p>
              )}
            </motion.div>
          </div>
        </motion.header>

        <motion.div
          className="max-w-5xl mx-auto px-4 lg:px-6 py-6 space-y-6"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          {/* Profile Information */}
          <motion.section variants={itemVariants}>
            <Card className="shadow-2xl border-primary/10">
              <div className="p-6">
                <h2 className="text-xl font-bold mb-4">Profile Information</h2>
                <div className="space-y-3">
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Name</label>
                    <p className="text-base">{user.name}</p>
                  </div>
                  {user.department && (
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Department</label>
                      <p className="text-base">{user.department}</p>
                    </div>
                  )}
                  {user.year && (
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Year</label>
                      <p className="text-base">{user.year} Year</p>
                    </div>
                  )}
                  {user.registerNumber && (
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Register Number</label>
                      <p className="text-base">{user.registerNumber}</p>
                    </div>
                  )}
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Email</label>
                    <p className="text-base">{user.email}</p>
                  </div>
                </div>
              </div>
            </Card>
          </motion.section>

          {/* Registered Events */}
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

          {/* Logout */}
          <motion.div variants={itemVariants}>
            <Button
              className="w-full lg:max-w-xs"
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
