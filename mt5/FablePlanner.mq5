// Chart-only planner. No trade functions, network calls or external dependencies.
#property strict
#property version "1.00"
input bool ShortPlan=false;
input double EquityRiskPct=1.0;
input double FixedRiskMoney=0.0; // positive value overrides percentage
input double RoundTripCostPerLot=0.0; // account currency
input int InitialStopTicks=100;
string prefix="FablePlan.";
bool ready=false;
bool MakeLine(string key,double price,color tint){
   string name=prefix+key;
   if(!ObjectCreate(0,name,OBJ_HLINE,0,0,price)) return false;
   ObjectSetInteger(0,name,OBJPROP_COLOR,tint);
   ObjectSetInteger(0,name,OBJPROP_SELECTABLE,true);
   ObjectSetInteger(0,name,OBJPROP_SELECTED,true);
   ObjectSetInteger(0,name,OBJPROP_WIDTH,2);
   ObjectSetString(0,name,OBJPROP_TOOLTIP,key);
   return true;
}
double Level(string key,double tick){
   double raw=ObjectGetDouble(0,prefix+key,OBJPROP_PRICE,0);
   return NormalizeDouble(MathRound(raw/tick)*tick,_Digits);
}
string Preview(){
   double tick=SymbolInfoDouble(_Symbol,SYMBOL_TRADE_TICK_SIZE);
   double step=SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_STEP);
   double minLot=SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_MIN);
   double maxLot=SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_MAX);
   if(tick<=0 || step<=0 || minLot<=0 || maxLot<minLot) return "Missing contract data";
   double entry=Level("Entry",tick), sl=Level("Stop",tick), tp=Level("Target",tick);
   int side=ShortPlan ? -1 : 1;
   if(entry<=0 || sl<=0 || tp<=0 || side*(entry-sl)<=0 || side*(tp-entry)<=0)
      return "Check entry, stop and target";
   double equity=AccountInfoDouble(ACCOUNT_EQUITY);
   double budget=FixedRiskMoney>0 ? FixedRiskMoney : equity*EquityRiskPct/100;
   if(budget<=0 || budget>equity) return "Invalid risk budget";
   ENUM_ORDER_TYPE kind=ShortPlan ? ORDER_TYPE_SELL : ORDER_TYPE_BUY;
   double loss=0,gain=0;
   if(!OrderCalcProfit(kind,_Symbol,minLot,entry,sl,loss) || loss>=0)
      return "Cannot value stop in account currency";
   double perLot=-loss/minLot+RoundTripCostPerLot;
   if(perLot*minLot>budget) return "Blocked: minimum lot exceeds budget";
   double lots=NormalizeDouble(MathFloor(MathMin(maxLot,budget/perLot)/step)*step,8);
   if(lots<minLot || lots>maxLot) return "No valid volume";
   if(!OrderCalcProfit(kind,_Symbol,lots,entry,sl,loss) ||
      !OrderCalcProfit(kind,_Symbol,lots,entry,tp,gain)) return "Valuation unavailable";
   loss=-loss+RoundTripCostPerLot*lots;
   gain-=RoundTripCostPerLot*lots;
   if(loss<=0 || loss>budget || gain<=0) return "Blocked: check risk or costs";
   return StringFormat("%s   %s lots   Risk %.2f / %.2f %s   Reward %.2f   R/R %.2f",
      ShortPlan?"SHORT":"LONG",DoubleToString(lots,8),loss,budget,
      AccountInfoString(ACCOUNT_CURRENCY),gain,gain/loss)
      +"\nEntry "+DoubleToString(entry,_Digits)+"   SL "+DoubleToString(sl,_Digits)
      +"   TP "+DoubleToString(tp,_Digits);
}
void Refresh(){ Comment("FABLE  /  PREVIEW ONLY  /  Drag lines\n",Preview()); }
int OnInit(){
   if(MQLInfoInteger(MQL_TESTER) && !MQLInfoInteger(MQL_VISUAL_MODE)) return INIT_FAILED;
   if(FixedRiskMoney<0 || RoundTripCostPerLot<0 || InitialStopTicks<1) return INIT_PARAMETERS_INCORRECT;
   prefix+=IntegerToString((long)GetTickCount64())+".";
   EventSetTimer(1);
   return INIT_SUCCEEDED;
}
void UpdatePlan(){
   if(ready){ Refresh(); return; }
   MqlTick quote;
   if(!SymbolInfoTick(_Symbol,quote)) return;
   double tick=SymbolInfoDouble(_Symbol,SYMBOL_TRADE_TICK_SIZE);
   double entry=ShortPlan ? quote.bid : quote.ask;
   double dist=(ShortPlan ? -1 : 1)*InitialStopTicks*tick;
   if(entry<=0 || tick<=0 || entry-dist<=0 || entry+2*dist<=0){ Comment("Waiting for quote or smaller InitialStopTicks"); return; }
   if(!MakeLine("Entry",entry,clrAqua) || !MakeLine("Stop",entry-dist,clrTomato)
      || !MakeLine("Target",entry+2*dist,clrLimeGreen)) return;
   ready=true;
   Refresh();
}
void OnTick(){ UpdatePlan(); }
void OnTimer(){ UpdatePlan(); }
void OnChartEvent(const int id,const long &l,const double &d,const string &s){
   if(id==CHARTEVENT_OBJECT_DRAG || id==CHARTEVENT_OBJECT_CHANGE) Refresh();
}
void OnDeinit(const int reason){
   EventKillTimer();
   if(prefix=="FablePlan.") return;
   ObjectDelete(0,prefix+"Entry");
   ObjectDelete(0,prefix+"Stop");
   ObjectDelete(0,prefix+"Target");
   Comment("");
}
