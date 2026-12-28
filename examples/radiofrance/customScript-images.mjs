import * as cheerio from "https://esm.sh/cheerio@1.0.0-rc.12";
import sharp from "npm:sharp@0.33.5";
import { Readable } from "node:stream";
// import { generateImage } from "./generate/gen_image.ts";

function getNameWithoutExt(name) {
  return /(.*)\.[^.]+$/.test(name) ? /(.*)\.[^.]+$/.exec(name)[1] : name;
}
const extensionRegEx = /\.([^.?]+)(\?.*)?$/i;

const ratio = 320 / 240;

function getExtension(name) {
  return extensionRegEx.exec(name)?.[1] || "";
}

let fetchedHTMLContent;
let $;
let nodes;
let names = [];

function loadContent(website, pagesCount) {
  return new Promise((resolve, reject) => {
    Promise.all(
      Array.apply(null, Array(pagesCount)).map((value, index) => {
        return fetch(
          `${website}?p=` +
            (index + 1)
        ).then((r) => r.text());
      })
    )
      .then((r) => {
        fetchedHTMLContent = r.reduce(
          (acc, value) => acc + "<br/>" + value,
          ""
        );
        $ = cheerio.load(fetchedHTMLContent);
        nodes = $(".card-title-container  a"); // This grabs the first image on the page
        console.log('names', nodes[0].attribs)
        nodes.map((i, n) => names.push(n.attribs['aria-label'].trim().toLowerCase()));
        if (nodes.length > 0) {
          console.log("nodes src:", nodes.length, names);
        }
        resolve();
      })
      .catch(reject);
  });
}

let contentLoadingPromise;
export async function fetchRssItemImage(item, opt) {
  if (!$) {
    if (contentLoadingPromise) {
      await contentLoadingPromise;
    } else {
      contentLoadingPromise = loadContent(opt.website, opt.websitePagesCount ?? 8);
      await contentLoadingPromise;
    }
  }
  const nodeIndex = names.findIndex(
    (n) => n.indexOf(item.title.toLowerCase()) !== -1
  );

  if (nodeIndex !== -1) {
    let url;
    try {
    // const img = node.parentNode.childNodes[0].childNodes[0].childNodes[3];
    const node = nodes[nodeIndex];
    console.log(
      "fetchRssItemImage found",
      item.title.toLowerCase(),
      nodeIndex,
      !!node
    );
    let parentDiv = node.parent.parent.parent.parent.parent;
      
      // console.log('parentDiv', parentDiv.attribs.class)
    const childImage =
      $(parentDiv).find('.ImageRatio-picture source');
      // console.log('childImage', childImage[0].attribs)
    // const childImage = parentDiv.children('img')
     url = ([...childImage].find(c=>c.attribs['type'] === 'image/jpeg') ?? childImage[0] ).attribs.srcset.split(', ').at(-1).split(' ')[0];
    console.log(`url ${url}`);
    if (url) {
      
      const tempFilePath = await Deno.makeTempFile({
        suffix: "." + (url.endsWith('webp=false')?'jpg':'webp'),
      });
      // const tempFilePath2 = await Deno.makeTempFile({
      //   suffix: ".png",
      // });

      const sharpStream = sharp({ failOn: "error" });
      const promise = sharpStream.metadata().then((metadata) => {
        const width = metadata.width;
        const height = metadata.height;
        const newWidth = Math.round(height * ratio);
        // return generateImage(item.title, tempFilePath2, opt.imageItemGenFont, {
        //   extent: `${newWidth}x120`,
        //   size: `${newWidth - 40}x80`,
        //   background: "transparent",
        // }).then(() => {
        return (
          sharpStream
            .extract({
              left: Math.round((width - newWidth) / 2),
              top: 0,
              width: newWidth,
              height,
            })
            // .composite([{ input: tempFilePath2, gravity: "south" }])
            .toFile(tempFilePath)
        );
        // });
      });
      const resp = await fetch(url);
      const readableStream = Readable.fromWeb(resp.body);
      readableStream.pipe(sharpStream);
      await promise;
      return tempFilePath;

    }
    } catch (error) {
      console.error('error fetching image for ', item.title.toLowerCase(),
      nodeIndex, url)
      throw error;
      
    }
  }
  return item["itunes:image"]?.["@href"];
}
