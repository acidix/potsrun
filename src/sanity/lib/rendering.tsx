import {
  PortableText,
  type PortableTextMarkComponentProps,
  type PortableTextProps,
  type PortableTextReactComponents,
  type PortableTextTypeComponentProps,
} from "next-sanity";
import Image from "next/image";
import { urlFor } from "./client";

type ImageValue = {
  _type: "image";
  alt?: string;
  asset?: { _ref?: string };
};

type LinkValue = {
  _type: "link";
  href?: unknown;
};

export function renderPortableText(blocks: PortableTextProps["value"]) {
  const components = {
    types: {
      image: ({ value }: PortableTextTypeComponentProps<ImageValue>) => {
        if (!value?.asset?._ref) {
          return null;
        }
        return (
          <Image
            alt={value.alt || " "}
            loading="lazy"
            width={800}
            height={600}
            src={urlFor(value)
              .width(800)
              .height(600)
              .fit("max")
              .auto("format")
              .url()}
          />
        );
      },
    },
    marks: {
      link: ({
        children,
        value,
      }: PortableTextMarkComponentProps<LinkValue>) => {
        const href = typeof value?.href === "string" ? value.href : "";
        if (!href) {
          return <>{children}</>;
        }

        const isInternalLink = href.startsWith("/") || href.startsWith("#");
        const hasProtocol = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(href);
        const allowedProtocols = ["http:", "https:", "mailto:", "tel:"];
        if (
          hasProtocol &&
          !allowedProtocols.some((protocol) =>
            href.toLowerCase().startsWith(protocol),
          )
        ) {
          return <>{children}</>;
        }

        const rel = isInternalLink ? undefined : "noopener noreferrer";
        const target = isInternalLink ? undefined : "_blank";

        return (
          <a href={href} rel={rel} target={target}>
            {children}
          </a>
        );
      },
    },
  };

  return (
    <PortableText
      value={blocks}
      components={components as unknown as PortableTextReactComponents}
    />
  );
}
