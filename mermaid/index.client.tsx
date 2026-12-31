import type { PluginClientContext } from "@getpaseo/plugin/client";
import { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { render } from "./shared/render";
function Diagram({
  client,
  code,
  color,
  dark,
}: {
  client: PluginClientContext;
  code: string;
  color: string;
  dark: boolean;
}) {
  const [picture, setPicture] = useState<{
    png: string;
    width: number;
    height: number;
  } | null>(null);
  const [source, setSource] = useState(false);
  const [failed, setFailed] = useState(false);
  const [scale, zoom] = useState(1);
  const [width, measure] = useState(0);
  useEffect(() => {
    let live = true;
    setPicture(null);
    setFailed(false);
    client.rpc(render, { code, dark }).then(
      (p) => {
        if (live) setPicture(p);
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [code, dark]);
  const size = Math.min(width, picture?.width || 1) * scale;
  return (
    <View onLayout={(e) => measure(e.nativeEvent.layout.width)}>
      <View style={{ flexDirection: "row", gap: 14, paddingVertical: 6 }}>
        {picture && (
          <>
            <Pressable onPress={() => setSource(!source)}>
              <Text style={{ color }}>{source ? "Diagram" : "Source"}</Text>
            </Pressable>
            <Pressable onPress={() => zoom(Math.max(0.25, scale - 0.25))}>
              <Text style={{ color }}>−</Text>
            </Pressable>
            <Text style={{ color }}>{scale * 100}%</Text>
            <Pressable onPress={() => zoom(Math.min(4, scale + 0.25))}>
              <Text style={{ color }}>+</Text>
            </Pressable>
          </>
        )}
      </View>
      {source || !picture ? (
        <Text selectable style={{ color }}>
          {failed ? "Unable to render Mermaid\n" : ""}
          {code}
        </Text>
      ) : (
        <ScrollView horizontal>
          <Image
            source={{ uri: "data:image/png;base64," + picture.png }}
            style={{
              width: size,
              height: (size * picture.height) / picture.width,
            }}
          />
        </ScrollView>
      )}
    </View>
  );
}
export default function contribute(client: PluginClientContext) {
  return client.addCodeBlockRenderer({
    id: "diagram",
    languages: ["mermaid"],
    render: ({ code, phase, theme }) =>
      phase === "complete" ? (
        <Diagram
          client={client}
          code={code}
          color={theme.colors.foreground}
          dark={theme.appearance === "dark"}
        />
      ) : null,
  });
}
