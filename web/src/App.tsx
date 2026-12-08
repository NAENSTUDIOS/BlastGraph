import { useBlastGraphStore } from "./app/store";
import { IntakeScreen } from "./features/intake/IntakeScreen";
import { WorkbenchShell } from "./features/workbench/WorkbenchShell";

export function App() {
  const activeView = useBlastGraphStore((s) => s.activeView);
  const bundle = useBlastGraphStore((s) => s.bundle);

  if (activeView === "intake" || !bundle) {
    return <IntakeScreen />;
  }
  return <WorkbenchShell />;
}

export default App;
