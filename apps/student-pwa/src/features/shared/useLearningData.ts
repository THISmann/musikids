import { useEffect } from "react";
import { useContent } from "../../services/content/contentStore";
import { useProgress } from "../../services/progress/progressStore";
import { useSession } from "../../services/session/sessionStore";

/** Charge les contenus et la progression nécessaires aux écrans d'apprentissage. */
export function useCurriculum() {
  const curriculum = useContent((s) => s.curriculum);
  const load = useContent((s) => s.loadCurriculum);
  const progress = useProgress((s) => s.byStep);
  const progressLoaded = useProgress((s) => s.loaded);
  const loadProgress = useProgress((s) => s.load);

  useEffect(() => {
    void load();
    if (!progressLoaded) void loadProgress();
  }, [load, loadProgress, progressLoaded]);

  return { curriculum: curriculum.data, status: curriculum.status, progress, retry: () => void load(true) };
}

export function useWorkshops() {
  const workshops = useContent((s) => s.workshops);
  const load = useContent((s) => s.loadWorkshops);
  useEffect(() => {
    void load();
  }, [load]);
  return { workshops: workshops.data, status: workshops.status, retry: () => void load(true) };
}

export function useClasses() {
  const authenticated = useSession((s) => s.status === "authenticated");
  const classes = useContent((s) => s.classes);
  const notifications = useContent((s) => s.notifications);
  const load = useContent((s) => s.loadClasses);
  useEffect(() => {
    if (authenticated) void load();
  }, [authenticated, load]);
  return { classes: classes.data, notifications: notifications.data, status: classes.status, retry: () => void load(true) };
}
