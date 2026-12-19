import React from 'react';
import { Image, StyleProp, ViewStyle } from 'react-native';

interface LiruneHeadingDividerProps {
  color: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

// 640x8 2x Retina subpixel anti-aliased tapered alpha mask, tinted dynamically via tintColor.
const TAPERED_DIVIDER_URI =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAoAAAAAICAYAAABpsU6/AAAEOklEQVR42u3bZ6+UVRSGYYooUkQs2BDsgthQUUEFLAgWLBQBe6GIolgoigooKqio2BV7BxQLoGLvjWoHsYD1b9y+JM9KVnb2OzMHchKTsz5c832Sk5P7mZ3VCGgUQgghhBAajvUfi4G3gDeBN4BFwALgdeA14FXgFWA+8DLwEjBP5gJzgBeBF4DngeeAZ4FngKeBp4AngSeAx4HHgEeB2cAjwMPAQ8CD8gBwP3AfcC9wDzALuBu4C7hTZgJ3ALcDtwEzgOnArXILcDMwDbgJuLH4wlNlCjAZuAG4HrhOJgHXAtcAE4EJMh4YB1wNXCVXAlcAY+Vy4DJgDHCpXAKMBi6WUcBIYIQMBy4CLpQLgPPlPOBc4Bw5GzhLzgSGAUNlCHCGDAYGyUBggJwOnCanAqdIf+BkOQk4UU6QfkBfOR7oI8fJscAxcrT0BnpJTzlKjgSOkB7SXQ6Xw4q/x0OlmxwiB8tB0lUOlANkf9lP9pUuso90lk6yt+wlezp7yO6ym+zq7CIdpYOzs7R3dpIdnR1ke2c7aeds62zjbO1s5bSVLRNtnC2c1k4rp2WihbN5ormzWWLTRLPEJommGU0SjTPin30IIWQC8N8iRv4pYuRv+Uv+lD9kXREla+V3+U1+lV+KOFkjP8tqWSU/yY9FpPwg38t38q18IytlRREsy2WZLJUl8rV8JV/KF/J5ES6fyafyiXwsH8mH8oG8L+/Ju/JOETBvy2IX1RbWFtcW2OstlAUuuC26Lbwtvi3ALcItxNMYtyC3KLcwtzi3QLdIt1C3WLdgt2i3cLd4t4C3iLeQn+2C3qLewj6Newt8i3wLfYt9C/5ZLvwt/tMBYCPAhoCNARsEM9wwSMeBDQQbCdPcWLDBkI4GGw6T3YCwEZEOiUluUNiosGHhx4UNDBsZNjT82LDBYaPDDw8bHzZAbISMyYwRGySjM8NklBso6UgZ7saKHyw2WvxwsfFiA8aPGBsyfszYoLFRMywzboYkI8eGjh87Nnj86LHhk46fdAD1dwOobAT1cyOobAiVjaFqg6jWUZQbRrWMo0oDqdJIyg0lP5Zyg6naaPLDqWw8+QFVNqLKhlSlQZWOKj+sqg2sdGSlQysdW35wta1xfOVGWG6M5UZZ2TjLjbRKgy033JpXGXKVRl21kdeshuFXpmkdNdlIjetRBGAEYARgBGAEYD0HoI/AXAj6X8RzUejDMI3Dvkkk+lDMxaIPRh+NPhxz8egD0kekD0kfkz4ofVT6sPRxWRaYPjJ9aJbFpg/ONDp9ePr4LAvQWkO01iCtFqaV4jQN1EqRmoZqtVhNg7Wu0boh4fp/jte6hGtdg3VDQ3Vjw7S+gjMCMAIwAjACMAIwAjACMAIwAjACMAIwAjACMAIwAjCegOMJOJ6A4wk4noDjCCSOQOIIJI5A4ggkhBAa9hFICCGEEEJoQP4DTN3mtnR5jaEAAAAASUVORK5CYII=';

/**
 * Subtle tapered fading accent divider rendered under primary Library headings.
 */
export const LiruneHeadingDivider: React.FC<LiruneHeadingDividerProps> = ({
  color,
  testID,
  style,
}) => (
  <Image
    testID={testID}
    source={{ uri: TAPERED_DIVIDER_URI }}
    resizeMode="stretch"
    accessible={false}
    importantForAccessibility="no-hide-descendants"
    style={[
      {
        width: '100%',
        maxWidth: 320,
        height: 3,
        marginTop: 6,
        tintColor: color,
      },
      style as StyleProp<import('react-native').ImageStyle>,
    ]}
  />
);
