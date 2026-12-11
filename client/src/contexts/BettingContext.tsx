import { createContext, useContext, useState, ReactNode } from "react";

interface BettingLottery {
  id: string;
  name: string;
  groupName?: string;
}

interface BettingContextType {
  currentLottery: BettingLottery | null;
  setCurrentLottery: (lottery: BettingLottery | null) => void;
}

const BettingContext = createContext<BettingContextType | undefined>(undefined);

export function BettingProvider({ children }: { children: ReactNode }) {
  const [currentLottery, setCurrentLottery] = useState<BettingLottery | null>(null);

  return (
    <BettingContext.Provider value={{ currentLottery, setCurrentLottery }}>
      {children}
    </BettingContext.Provider>
  );
}

export function useBettingContext() {
  const context = useContext(BettingContext);
  if (!context) {
    throw new Error("useBettingContext must be used within BettingProvider");
  }
  return context;
}
