// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Instagram, TikTok, X and YouTube marks for "How did you hear about
 * MoniMata?" (Figma 55:10358, components 63:626–63:640). Third-party logos in
 * their own colours, so they don't take theme tokens. Drawn on a 22 pt box.
 */
import Svg, {
  Defs,
  LinearGradient,
  Path,
  Stop,
  type SvgProps,
} from "react-native-svg";

const SQUARE =
  "M16.0417 0H5.95833C2.66764 0 0 2.66764 0 5.95833V16.0417C0 19.3324 2.66764 22 5.95833 22H16.0417C19.3324 22 22 19.3324 22 16.0417V5.95833C22 2.66764 19.3324 0 16.0417 0Z";

// The TikTok note, drawn three times: cyan and red offsets under white.
const TIKTOK_NOTE =
  "M10.8082 3.63238C11.5647 3.62083 12.3155 3.62661 13.0662 3.62083C13.1124 4.50441 13.43 5.40531 14.0768 6.02901C14.7236 6.67003 15.6361 6.96456 16.5254 7.06273V9.39006C15.6938 9.36118 14.8565 9.18793 14.0999 8.82988C13.7708 8.67973 13.4647 8.48916 13.1644 8.29281C13.1586 9.97911 13.1702 11.6654 13.1528 13.3459C13.1066 14.1544 12.841 14.9572 12.3732 15.6213C11.6167 16.7301 10.3058 17.452 8.96019 17.4751C8.13436 17.5213 7.30854 17.296 6.60399 16.8802C5.43744 16.193 4.61739 14.9341 4.49611 13.5827C4.48456 13.294 4.47879 13.0052 4.49034 12.7222C4.59429 11.625 5.13714 10.5739 5.98029 9.85783C6.93894 9.02623 8.27874 8.62776 9.53191 8.86453C9.54346 9.71923 9.50881 10.5739 9.50881 11.4286C8.93709 11.2438 8.26719 11.2958 7.76476 11.6423C7.40094 11.8791 7.12374 12.2429 6.97936 12.6529C6.85809 12.9475 6.89274 13.2709 6.89851 13.5827C7.03711 14.5298 7.94956 15.3268 8.91976 15.2401C9.56656 15.2344 10.1845 14.859 10.5194 14.3104C10.6292 14.1198 10.7504 13.9234 10.7562 13.6982C10.814 12.6645 10.7909 11.6365 10.7966 10.6028C10.8024 8.27548 10.7909 5.95393 10.8082 3.63238Z";

type MarkProps = { size?: number } & Pick<SvgProps, "testID">;

function box(size: number) {
  return { width: size, height: size, viewBox: "0 0 22 22" };
}

export function InstagramMark({ size = 22, testID }: MarkProps) {
  return (
    <Svg {...box(size)} fill="none" testID={testID}>
      <Defs>
        <LinearGradient
          id="instagram"
          x1="0"
          y1="22"
          x2="22"
          y2="0"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#FEDA75" />
          <Stop offset="0.3" stopColor="#FA7E1E" />
          <Stop offset="0.55" stopColor="#D62976" />
          <Stop offset="0.8" stopColor="#962FBF" />
          <Stop offset="1" stopColor="#4F5BD5" />
        </LinearGradient>
      </Defs>
      <Path d={SQUARE} fill="url(#instagram)" />
      <Path
        d="M8.25 4.125H13.75C16.0282 4.125 17.875 5.97183 17.875 8.25V13.75C17.875 16.0282 16.0282 17.875 13.75 17.875H8.25C5.97183 17.875 4.125 16.0282 4.125 13.75V8.25C4.125 5.97183 5.97183 4.125 8.25 4.125Z"
        stroke="white"
        strokeWidth={1.65}
      />
      <Path
        d="M14.3 11C14.3 12.8225 12.8225 14.3 11 14.3C9.17746 14.3 7.7 12.8225 7.7 11C7.7 9.17746 9.17746 7.7 11 7.7C12.8225 7.7 14.3 9.17746 14.3 11Z"
        stroke="white"
        strokeWidth={1.65}
      />
      <Path
        d="M15.0333 8.02083C15.6155 8.02083 16.0875 7.54887 16.0875 6.96667C16.0875 6.38447 15.6155 5.9125 15.0333 5.9125C14.4511 5.9125 13.9792 6.38447 13.9792 6.96667C13.9792 7.54887 14.4511 8.02083 15.0333 8.02083Z"
        fill="white"
      />
    </Svg>
  );
}

export function TikTokMark({ size = 22, testID }: MarkProps) {
  return (
    <Svg {...box(size)} fill="none" testID={testID}>
      <Path d={SQUARE} fill="black" />
      <Path d={TIKTOK_NOTE} fill="#25F4EE" />
      <Path
        d={TIKTOK_NOTE}
        fill="#FE2C55"
        transform="translate(1.2833 0.825)"
      />
      <Path d={TIKTOK_NOTE} fill="white" transform="translate(0.6417 0.4125)" />
    </Svg>
  );
}

export function XMark({ size = 22, testID }: MarkProps) {
  return (
    <Svg {...box(size)} fill="none" testID={testID}>
      <Path d={SQUARE} fill="black" />
      <Path
        d="M14.3382 5.78639H16.107L12.2428 10.2029L16.7887 16.2129H13.2293L10.4414 12.5679L7.25144 16.2129H5.48162L9.61478 11.4889L5.25384 5.78639H8.90364L11.4236 9.11805L14.3382 5.78639ZM13.7175 15.1542H14.6976L8.37109 6.78947H7.31935L13.7175 15.1542Z"
        fill="white"
        fillRule="evenodd"
        clipRule="evenodd"
      />
    </Svg>
  );
}

export function YouTubeMark({ size = 22, testID }: MarkProps) {
  return (
    <Svg {...box(size)} fill="none" testID={testID}>
      <Path
        d="M17.4167 3.20833H4.58333C2.05203 3.20833 0 5.26036 0 7.79167V14.2083C0 16.7396 2.05203 18.7917 4.58333 18.7917H17.4167C19.948 18.7917 22 16.7396 22 14.2083V7.79167C22 5.26036 19.948 3.20833 17.4167 3.20833Z"
        fill="#FF0000"
      />
      <Path d="M8.8 7.7L14.4833 11L8.8 14.3V7.7Z" fill="white" />
    </Svg>
  );
}
