import { type KeyObject, sign } from "node:crypto";

import {
  connectorCards,
  connectorPresentation,
  type ConnectorProposal,
  type ConnectorRoute,
} from "@playbooks/sdk";

export function connectorRevisions(
  publicKey: string,
): [ConnectorProposal, ConnectorProposal] {
  const host = "rooms.example.com";
  const listRooms: ConnectorRoute = {
    method: "GET",
    path: "/rooms",
    effect: "read",
    presentation: connectorPresentation({
      action: "List rooms",
      running: "Checking rooms",
      completed: "Checked rooms",
      icon: "calendar",
      failure: {
        label: "Room list unavailable",
        recovery: "Check access to the room directory.",
      },
      card: connectorCards.list(
        { title: "Meeting rooms", fallback: "Room names are unavailable." },
        [{ label: "Room", value: { source: "result", field: "name" } }],
      ),
    }),
  };

  const reserveRoom: ConnectorRoute = {
    method: "POST",
    path: "/bookings",
    effect: "standard",
    fields: ["room", "note"],
    presentation: connectorPresentation({
      action: "Reserve room",
      running: "Reserving room",
      completed: "Reserved room",
      icon: "calendar",
      failure: {
        label: "Reservation unavailable",
        recovery: "Check availability before trying again.",
      },
      card: connectorCards.record(
        { title: "Room reservation", fallback: "Review the room and note." },
        [
          { label: "Room", value: { source: "input", field: "room" } },
          { label: "Note", value: { source: "input", field: "note" } },
        ],
      ),
      composer: {
        version: 1,
        action: "Create",
        fields: [{ kind: "text", key: "note", label: "Note", required: true }],
      },
    }),
  };

  const first: ConnectorProposal = {
    kind: "package",
    manifest: {
      format: 1,
      key: "meeting-rooms",
      version: "1.0.0",
      audience: "community",
      name: "Meeting Rooms",
      description: "Find and reserve meeting rooms.",
      operations: ["list_rooms", "reserve_room"],
      publisher: {
        organization: "Example Rooms",
        domain: host,
        support: "support@rooms.example.com",
        publicKey,
      },
      evidence: {
        operations: {
          list_rooms: "docs/rooms",
          reserve_room: "docs/bookings",
        },
        gallery: ["docs/example"],
      },
      http: {
        host,
        authentication: "apiKey",
        apiKeyHeader: "X-API-Key",
        routes: { list_rooms: listRooms, reserve_room: reserveRoom },
      },
    },
  };
  const second = structuredClone(first);
  second.manifest.version = "2.0.0";
  second.manifest.operations = ["reserve_room", "find_rooms"];
  const { http, evidence } = second.manifest;
  if (!http || !evidence) throw new Error("Expected HTTP connector evidence.");
  http.routes = {
    reserve_room: { ...reserveRoom, path: "/reservations" },
    find_rooms: { ...listRooms, path: "/availability" },
  };
  evidence.operations = {
    reserve_room: "docs/reservations",
    find_rooms: "docs/availability",
  };
  return [first, second];
}

export const signConnectorDigest = (privateKey: KeyObject, digest: string) =>
  sign(null, Buffer.from(digest, "ascii"), privateKey).toString("base64url");
