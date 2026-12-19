import React from "react";
import { render, screen } from "@testing-library/react";
import moment from "moment-timezone";
import NextMatch from "./NextMatch";
import { sanityFetch } from "../../sanity/lib/client";
import {
  allClubEventLocationsQuery,
  upcomingClubEventsQuery,
} from "../../sanity/lib/queries";

jest.mock("../../sanity/lib/client", () => {
  const chain = {
    width: () => chain,
    height: () => chain,
    url: () => "https://example.com/image.jpg",
  };
  return { sanityFetch: jest.fn(), urlFor: () => chain };
});

jest.mock("next/image", () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    // eslint-disable-next-line @next/next/no-img-element
    return <img alt={(props.alt as string) ?? ""} />;
  },
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a {...props}>{children}</a>
  ),
}));

const mockSanityFetch = sanityFetch as jest.Mock;

const LOCATIONS = [
  { place: "BioCompany" },
  { place: "Meilenweit" },
  { place: "Weberplatz" },
  { place: "Dampfmaschinenhaus" },
];

function mockData(events: unknown[] = [], locations = LOCATIONS) {
  mockSanityFetch.mockImplementation(({ query }: { query: string }) => {
    if (query === upcomingClubEventsQuery) return Promise.resolve(events);
    if (query === allClubEventLocationsQuery) return Promise.resolve(locations);
    return Promise.resolve([]);
  });
}

function thursday(weeksAhead: number) {
  const now = moment().tz("Europe/Berlin");
  const next = now.clone().day(4).hour(19).minute(0).second(0);
  if (next.isBefore(now)) next.add(7, "days");
  return next.add(weeksAhead * 7, "days");
}

describe("NextMatch", () => {
  beforeEach(() => {
    mockSanityFetch.mockReset();
  });

  it("shows the upcoming Sanity event when one is scheduled", async () => {
    mockData([
      { place: "Testplatz", date: thursday(0).toISOString(), lat: 52.4, lng: 13.0 },
    ]);

    const { container } = render(<NextMatch />);

    await screen.findByText("Nächster Donnerstagslauf");
    expect(container.querySelector("h2 + .sub-title")).toHaveTextContent(
      "Testplatz",
    );
    expect(
      container.querySelector(".next-locations-item.is-current h3"),
    ).toHaveTextContent("Testplatz");
  });

  it("shows the regular meeting time next to the date", async () => {
    mockData([]);

    const { container } = render(<NextMatch />);

    await screen.findByText("Nächster Donnerstagslauf");
    const time = container.querySelector(".next-match-time");
    expect(time).toHaveTextContent("19:00 Uhr");
    expect(time).not.toHaveClass("is-changed");
    expect(container.querySelector("h2 + .sub-title")).toHaveTextContent(
      `${thursday(0).format("DD.MM.YYYY")}, 19:00 Uhr`,
    );
  });

  it("highlights a meeting time that differs from the regular one", async () => {
    mockData([
      {
        place: "Testplatz",
        date: thursday(0).clone().hour(18).minute(30).toISOString(),
      },
    ]);

    const { container } = render(<NextMatch />);

    await screen.findByText("Nächster Donnerstagslauf");
    const time = container.querySelector(".next-match-time");
    expect(time).toHaveTextContent("18:30 Uhr");
    expect(time).toHaveClass("is-changed");
    expect(time).toHaveAttribute("title", "Abweichende Uhrzeit");
  });

  it("falls back to the rotation when there are no events", async () => {
    mockData([]);

    render(<NextMatch />);

    expect(
      await screen.findByText("Nächster Donnerstagslauf")
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(
        /BioCompany|Meilenweit|Weberplatz|Dampfmaschinenhaus/
      ).length
    ).toBeGreaterThan(0);
  });

  it("announces that no date is known when data is empty", async () => {
    mockData([], []);

    render(<NextMatch />);

    expect(
      await screen.findByText("Der nächste Termin wird bald bekannt gegeben.")
    ).toBeInTheDocument();
  });

  it("marks a skipped run and counts down to the next one", async () => {
    mockData([
      {
        date: thursday(0).clone().startOf("day").toISOString(),
        skipEvent: true,
        skipReason: "Weihnachten",
      },
    ]);

    const { container } = render(<NextMatch />);

    const skippedDate = thursday(0).format("DD.MM.");
    expect(
      await screen.findByText(`Kein Lauf am ${skippedDate}`, { exact: false }),
    ).toHaveTextContent(`Kein Lauf am ${skippedDate} · Weihnachten`);
    expect(screen.getByText(/Fällt aus/)).toHaveTextContent(
      "Fällt aus · Weihnachten",
    );
    expect(container.querySelector("h2 + .sub-title")).toHaveTextContent(
      thursday(1).format("DD.MM.YYYY"),
    );

    const items = container.querySelectorAll(".next-locations-item");
    expect(items).toHaveLength(4);
    expect(items[0]).toHaveClass("is-skipped");
    expect(items[0]).not.toHaveClass("is-current");
    expect(items[0].querySelector("s")).not.toBeNull();
    expect(items[1]).toHaveClass("is-current");
  });

  it("lists consecutive skipped runs in one notice block", async () => {
    mockData([
      { date: thursday(0).toISOString(), skipEvent: true },
      { date: thursday(1).toISOString(), skipEvent: true },
    ]);

    const { container } = render(<NextMatch />);

    await screen.findByText("Nächster Donnerstagslauf");
    const blocks = container.querySelectorAll(".next-match-notices");
    expect(blocks).toHaveLength(1);
    const notices = blocks[0].querySelectorAll(".next-match-notice");
    expect(Array.from(notices, (n) => n.textContent)).toEqual([
      `Kein Lauf am ${thursday(0).format("DD.MM.")}`,
      `Kein Lauf am ${thursday(1).format("DD.MM.")}`,
    ]);
  });

  it("shows no skip notice when nothing is skipped", async () => {
    mockData([]);

    const { container } = render(<NextMatch />);

    await screen.findByText("Nächster Donnerstagslauf");
    expect(container.querySelector(".next-match-notice")).toBeNull();
    expect(container.querySelector(".is-skipped")).toBeNull();
  });
});
