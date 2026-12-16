import { useEffect } from "react";
import { RouterProvider } from "react-router";
import { useSession } from "../services/session/sessionStore";
import { startOutboxSync } from "../services/storage/outbox";
import { Spinner } from "../ui/components/controls";
import { registerServiceWorker } from "./pwa/registerSW";
import { router } from "./router";

export function App() {
  const status = useSession((s) => s.status);
  const init = useSession((s) => s.init);

  useEffect(() => {
    void init();
    registerServiceWorker();
  }, [init]);

  useEffect(() => {
    if (status !== "authenticated") return undefined;
    return startOutboxSync();
  }, [status]);

  if (status === "loading") {
    return (
      <div className="center-screen">
        <Spinner label="MusiKids se prépare…" />
      </div>
    );
  }
  return <RouterProvider router={router} />;
}
