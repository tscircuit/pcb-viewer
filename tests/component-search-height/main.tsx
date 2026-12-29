import { createRoot } from "react-dom/client"
import { ComponentSearch } from "../../src/components/ComponentSearch"
import { ToolbarButton } from "../../src/components/ToolbarButton"
import { useIsSmallScreen } from "../../src/hooks/useIsSmallScreen"

const HeightFixture = () => {
  const isSmallScreen = useIsSmallScreen()
  return (
    <div className="host">
      <ComponentSearch elements={[]} onSelect={() => {}} />
      <div data-testid="reference">
        <ToolbarButton isSmallScreen={isSmallScreen}>PCB</ToolbarButton>
      </div>
    </div>
  )
}

createRoot(document.getElementById("root")!).render(<HeightFixture />)
