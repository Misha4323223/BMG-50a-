import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useAuthQuery } from "@/hooks/use-auth";
import { useLocation } from "wouter";
import DraggableHologram from "@/components/draggable-hologram";

interface LoginFormData {
  username: string;
  password: string;
}

export default function Login() {
  const [formData, setFormData] = useState<LoginFormData>({
    username: "",
    password: ""
  });
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const { login } = useAuthQuery();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const success = await login(formData.username, formData.password);
      
      if (success) {
        toast({
          title: "Успешный вход",
          description: "Добро пожаловать в систему!"
        });
        setLocation("/"); // Переход на главную страницу
      } else {
        toast({
          title: "Ошибка входа",
          description: "Неверные учетные данные",
          variant: "destructive"
        });
      }
    } catch (error) {
      toast({
        title: "Ошибка сети",
        description: "Не удалось подключиться к серверу",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (field: keyof LoginFormData, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  return (
    <div className="min-h-screen bg-black flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-gradient-to-br from-purple-900/20 via-black to-cyan-900/20" />
      
      <div className="relative w-full max-w-md animate-in fade-in duration-700">
        <Card className="w-full bg-black/80 backdrop-blur-sm border-cyan-500/30 shadow-2xl relative overflow-visible">
          {/* Фиксированная голограмма над надписью с эффектом свечения */}
          <div className="absolute -top-[79px] left-0 right-0 flex justify-center z-10">
            <div className="drop-shadow-[0_0_35px_rgba(6,182,212,0.6)] animate-in zoom-in duration-1000">
              <DraggableHologram
                isVisible={true}
                onClose={() => {}}
                isStreaming={false}
                isListening={false}
                chatType="wholesale"
                positionMode="absolute"
                hideControls={true}
                storageKey="hologram-login"
                defaultSize={{ width: 320, height: 480 }}
              />
            </div>
          </div>
          
          <CardHeader className="text-center space-y-3 pt-80 animate-in slide-in-from-bottom duration-1000 delay-300">
            <CardTitle className="text-4xl font-bold bg-gradient-to-r from-cyan-400 to-purple-600 bg-clip-text text-transparent">
              BMGBRAND AI
            </CardTitle>
            <CardDescription className="text-cyan-300/80 text-sm">
              Делаем вещи, которые носим сами.
            </CardDescription>
          </CardHeader>
        
        <CardContent className="animate-in fade-in slide-in-from-bottom duration-1000 delay-500">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="username" className="text-cyan-300">
                Имя пользователя
              </Label>
              <Input
                id="username"
                type="text"
                value={formData.username}
                onChange={(e) => handleInputChange("username", e.target.value)}
                className="bg-black/50 border-cyan-500/30 text-white placeholder:text-gray-400 focus:border-cyan-400 transition-all duration-200"
                placeholder="Введите имя пользователя"
                required
                data-testid="input-username"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="password" className="text-cyan-300">
                Пароль
              </Label>
              <Input
                id="password"
                type="password"
                value={formData.password}
                onChange={(e) => handleInputChange("password", e.target.value)}
                className="bg-black/50 border-cyan-500/30 text-white placeholder:text-gray-400 focus:border-cyan-400 transition-all duration-200"
                placeholder="Введите пароль"
                required
                data-testid="input-password"
              />
            </div>
            
            <Button
              type="submit"
              disabled={isLoading}
              className="w-full bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-600 hover:to-purple-700 text-white font-semibold py-2 px-4 rounded-lg transition-all duration-200 transform hover:scale-105"
              data-testid="button-login"
            >
              {isLoading ? "Вход..." : "Войти"}
            </Button>
          </form>
        </CardContent>
        </Card>
      </div>
    </div>
  );
}