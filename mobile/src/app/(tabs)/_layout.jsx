import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";

import { api } from "../../lib/api";
import { COLORS } from "../../lib/format";
import { usePoll } from "../../lib/usePoll";

function icon(name) {
  return function TabBarIcon({ color, size, focused }) {
    return <Ionicons name={focused ? name : `${name}-outline`} size={size} color={color} />;
  };
}

export default function TabsLayout() {
  const summary = usePoll(api.summary, [], 15000);
  const open = summary.data?.open_alerts;
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: COLORS.blue,
        tabBarInactiveTintColor: COLORS.ink3,
        tabBarStyle: { borderTopColor: COLORS.line, height: 62, paddingTop: 6 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
        headerStyle: { backgroundColor: COLORS.blue },
        headerTintColor: "#fff",
        headerTitleStyle: { fontWeight: "800" },
        sceneStyle: { backgroundColor: COLORS.page },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Accueil", headerShown: false, tabBarIcon: icon("home") }} />
      <Tabs.Screen name="stations" options={{ title: "Réseau", tabBarIcon: icon("radio") }} />
      <Tabs.Screen
        name="alerts"
        options={{
          title: "Alertes",
          tabBarIcon: icon("notifications"),
          tabBarBadge: open ? open : undefined,
          tabBarBadgeStyle: { backgroundColor: COLORS.critical, fontSize: 10 },
        }}
      />
      <Tabs.Screen name="predict" options={{ title: "IA", tabBarIcon: icon("sparkles") }} />
      <Tabs.Screen name="settings" options={{ title: "Réglages", tabBarIcon: icon("settings") }} />
    </Tabs>
  );
}
