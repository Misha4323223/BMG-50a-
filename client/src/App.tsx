import { Switch, Route } from "wouter";
import { useEffect } from "react";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Chat from "@/pages/chat";
import Login from "@/pages/login";
import Admin from "@/pages/admin";
import { useAuthQuery } from "@/hooks/use-auth";
import { HologramProvider, useHologramState } from "@/hooks/use-hologram";

function ProtectedRoute({ component: Component, ...props }: { component: any; [key: string]: any }) {
  const { isAuthenticated, isLoading } = useAuthQuery();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="text-cyan-400 text-xl">Загрузка...</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Login />;
  }

  return <Component {...props} />;
}

// Стабильные компоненты для роутов (избегаем пересоздания при ре-рендере)
const ChatGeneral = () => <ProtectedRoute component={Chat} />;
const ChatDesign = () => <ProtectedRoute component={Chat} initialChatType="design" />;
const ChatPrivate = () => <ProtectedRoute component={Chat} initialChatType="private" />;
const ChatWholesale = () => <ProtectedRoute component={Chat} initialChatType="wholesale" />;

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/admin" component={Admin} />
      {/* Специфичные роуты сначала */}
      <Route path="/design" component={ChatDesign} />
      <Route path="/chat/design" component={ChatDesign} />
      <Route path="/private" component={ChatPrivate} />
      <Route path="/chat/private" component={ChatPrivate} />
      <Route path="/wholesale" component={ChatWholesale} />
      <Route path="/chat/wholesale" component={ChatWholesale} />
      <Route path="/dashboard/wholesale" component={ChatWholesale} />
      {/* Общие роуты в конце (чтобы не перехватывали специфичные) */}
      <Route path="/chat" component={ChatGeneral} />
      <Route path="/" component={ChatGeneral} />
      <Route component={NotFound} />
    </Switch>
  );
}

function AppContent() {
  const hologramState = useHologramState();

  return (
    <HologramProvider value={hologramState}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </HologramProvider>
  );
}

function App() {
  useEffect(() => {
    // Enable dark mode by default for cyberpunk theme
    document.documentElement.classList.add('dark');
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AppContent />
    </QueryClientProvider>
  );
}

export default App;
