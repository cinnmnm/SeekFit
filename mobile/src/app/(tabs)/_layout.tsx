import { Tabs } from 'expo-router/js-tabs';
import { C, Icon, type IconName } from '../../ui/kit.tsx';

const TABS: [string, string, IconName][] = [['index', 'Wardrobe', 'hanger'], ['calendar', 'Calendar', 'calendar-month-outline'], ['stats', 'Stats', 'chart-bar'], ['more', 'More', 'dots-horizontal']];

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: C.accent, tabBarInactiveTintColor: C.soft, sceneStyle: { backgroundColor: C.bg }, tabBarStyle: { backgroundColor: C.card, borderTopColor: C.line }, tabBarLabelStyle: { fontFamily: 'Inter_500Medium', fontSize: 11 } }}>
      {TABS.map(([name, title, icon]) => <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ color }) => <Icon name={icon} size={24} color={String(color)} /> }} />)}
    </Tabs>
  );
}
