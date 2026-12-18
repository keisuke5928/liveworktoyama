// Rich menu: 2500 x 843, three columns and two rows. Each button sends a postback the bot answers
// in the friend's language (replies are free). The picture is static/img/line-richmenu.png.
const W = 833, H = 421;
const cell = (col, row, data, label) => ({
  bounds: { x: col * W, y: row * H, width: col === 2 ? 2500 - 2 * W : W, height: row === 1 ? 843 - H : H },
  action: { type: "postback", data, label },
});

export const RICH_MENU = {
  size: { width: 2500, height: 843 },
  selected: true,
  name: "lwt-main",
  chatBarText: "Menu",
  areas: [
    cell(0, 0, "m=guides", "Guides"),
    cell(1, 0, "m=jobs", "Jobs"),
    cell(2, 0, "m=news", "News"),
    cell(0, 1, "m=help", "Help"),
    cell(1, 1, "m=emergency", "Emergency"),
    cell(2, 1, "m=lang", "Language"),
  ],
};
