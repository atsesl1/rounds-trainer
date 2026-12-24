const scope = self.registration.scope;
const prefix = 'rounds-pwa:' + encodeURIComponent(scope) + ':';
const cacheName = prefix + "1032df863893025d06e8";
const paths = ["index.html","style.css","catalog.js","model.js","voice.js","track.js","playback.js","technique.js","boxing.js","lifting.js","camera.js","pose-worker.js","player.js","app.js","kettlebells.jpg","coach-ru.json","coach-ru.pcm","icon.svg","manifest.webmanifest","apple-touch-icon.png","icon-192.png","icon-512.png","technique/march.mp4","technique/march.jpg","technique/boxer-step.mp4","technique/boxer-step.jpg","technique/side-step.mp4","technique/side-step.jpg","technique/line-step.mp4","technique/line-step.jpg","technique/lateral-shuffle.mp4","technique/lateral-shuffle.jpg","technique/shadow-rope.mp4","technique/shadow-rope.jpg","technique/shadow-boxing.mp4","technique/shadow-boxing.jpg","technique/cross-march.mp4","technique/cross-march.jpg","technique/goblet-squat.mp4","technique/goblet-squat.jpg","technique/deadlift.mp4","technique/deadlift.jpg","technique/double-deadlift.mp4","technique/double-deadlift.jpg","technique/row.mp4","technique/row.jpg","technique/knee-pushup.mp4","technique/knee-pushup.jpg","technique/pushup.mp4","technique/pushup.jpg","technique/lateral-raise.mp4","technique/lateral-raise.jpg","technique/split-squat.mp4","technique/split-squat.jpg","technique/suitcase-march.mp4","technique/suitcase-march.jpg","technique/floor-press.mp4","technique/floor-press.jpg","technique/hammer-curl.mp4","technique/hammer-curl.jpg","technique/stance-rock.mp4","technique/stance-rock.jpg","technique/stance-slide.mp4","technique/stance-slide.jpg","technique/weight-shift.mp4","technique/weight-shift.jpg","technique/turn-shift.mp4","technique/turn-shift.jpg","technique/quick-squat.mp4","technique/quick-squat.jpg","technique/loose-march.mp4","technique/loose-march.jpg","technique/dumbbell-squat.mp4","technique/dumbbell-squat.jpg","technique/calf-raise.mp4","technique/calf-raise.jpg","technique/bell-row.mp4","technique/bell-row.jpg","technique/pair-squat.mp4","technique/pair-squat.jpg","technique/pause-pushup.mp4","technique/pause-pushup.jpg","technique/slow-pushup.mp4","technique/slow-pushup.jpg","technique/staggered-deadlift.mp4","technique/staggered-deadlift.jpg","technique/pause-row.mp4","technique/pause-row.jpg","technique/pause-squat.mp4","technique/pause-squat.jpg","technique/pause-split.mp4","technique/pause-split.jpg","technique/pair-split.mp4","technique/pair-split.jpg","technique/slow-press.mp4","technique/slow-press.jpg","technique/slow-calf.mp4","technique/slow-calf.jpg","technique/slow-march.mp4","technique/slow-march.jpg","technique/hold-march.mp4","technique/hold-march.jpg","technique/box-stance.mp4","technique/box-reset.mp4","technique/box-back.mp4","technique/box-angle.mp4","technique/box-guardSide.mp4","technique/box-stepJab.mp4","technique/box-doubleJab.mp4","technique/box-left.mp4","technique/box-right.mp4","technique/box-parry.mp4","technique/box-cover.mp4","technique/box-two.mp4","technique/box-jab.mp4","technique/box-slipL.mp4","technique/box-slipR.mp4","technique/box-three.mp4","technique/box-four.mp4","technique/box-escape.mp4","technique/box-change.mp4","technique/box-returnL.mp4","technique/box-returnR.mp4","technique/box-block.mp4","technique/box-burst.mp4","vision/LICENSE","vision/NOTICE","vision/vision_bundle.js","vision/vision_wasm_internal.js","vision/vision_wasm_internal.wasm","vision/pose.task","coach-lift.pcm","pwa-register.js"];
const integrity = {"index.html":"sha256-HnT/iJnI4ZyppvVXAau/WBUwux/epNkTcGzC0H77Ttg=","style.css":"sha256-Svwi/uFHhd2fR4SsQOvhZ9+D8CGfi79PBB5XOUZUNFE=","catalog.js":"sha256-wCiYopKab3M5Z2jw9/Wmc8aadrowr4b8OhHzbfFt4rg=","model.js":"sha256-bsECAx75L4goSt1XsK+V1ha9m1DR78dbOgfzy9iuIyM=","voice.js":"sha256-ffbV2HAyv1xzDrRDe/V/9v6nTowW+TExhnEAdb1lSYE=","track.js":"sha256-ipDYN0TLxG86LTEQCcM0dFcLWqx2G1X6Jq4v3ObZWCQ=","playback.js":"sha256-3UVpgEvUKU2PUcrxSdCQEaIrN5D26q9SZxkrgmf2feQ=","technique.js":"sha256-SHWK/X++ZRvcYfIBghrJU32hc0Zo5c6ZTOWIbrPRM7E=","boxing.js":"sha256-oFMpwryl4ac88tTpRnaPya/mT9yqiWZVw7reCwAKKJw=","lifting.js":"sha256-klY9lM3rOSAdM2diOx0krlfj4R/CjSzjuTg8cm5PPJs=","camera.js":"sha256-L5OlbLKkEOJQSCY6zrAe0a7UPNb7LTyrJY31S8cPqEA=","pose-worker.js":"sha256-kQ52LiCSLDfvJCm/2kU1YjQ76toZTsv/Vuq1Zm5IDTQ=","player.js":"sha256-HXCqbjsHCRpq2empBF7+uJwMd1UklQDWOgcdtpog10A=","app.js":"sha256-G2K43uOfCtNV8DBpj8wX09SpxApixLPynuMY1plp+YY=","kettlebells.jpg":"sha256-BZKfMDPhlzESk9w4iVORNei3H5jv1mU6pzrkMbkPWiw=","coach-ru.json":"sha256-oMpIbDlVAplNdWOMInrnGRMFHnlwBrZLOS9sYjVd26s=","coach-ru.pcm":"sha256-1gXtPo027hMDmVdV/rVd2X1mkOCvtSp+fTxcLr5u+PA=","icon.svg":"sha256-QWWFerYLMYp3BpEgben2pC1wejFgjQaWE8ktgWkHaiI=","manifest.webmanifest":"sha256-0uRy8ARiBQFA0b7r5tBCI2vIrv1tcc/pk399BNY3hrA=","apple-touch-icon.png":"sha256-RUT7R3IY6rUbX+Bijp07CFqfjKyIFRxOKmKHrUH5ppY=","icon-192.png":"sha256-VLHfrzwQ6mFqzZkDgSoULSCfBXFTj6WdatN4VbxwNVM=","icon-512.png":"sha256-ijstDBEtv6Md2x3Yr6bqe7u+urQPOCgnonQPquTz9+E=","technique/march.mp4":"sha256-FcvzEZtjzZuEbfjrcpAmM/eW6lBgxdndpipDLO/UYPk=","technique/march.jpg":"sha256-CMHQdlfU8BN5SsfNttNYX7RZPfUQKxlz7MH2siaQ590=","technique/boxer-step.mp4":"sha256-Iua7gJGa10b0mb6Eg3y3DrWl7BcRLPw/edfGWbelp3o=","technique/boxer-step.jpg":"sha256-Tn0JTaYQ68LFeu+Fn0m21aDXDDA7kyOz9aR280BDrag=","technique/side-step.mp4":"sha256-lWMfJr83xpwRKcwZhoRlX0+ExWjIaSwIOUb6v47LAwM=","technique/side-step.jpg":"sha256-LPZehASNVKyq9EtF1gSBHZDFmNTgfWBCe1uHSc/2gpo=","technique/line-step.mp4":"sha256-vhMuhpQssQGVbiwNyHBvqEdLXaFy+fFLghTkcVo3/mY=","technique/line-step.jpg":"sha256-Xhp23/xIeTPdvJWwHtQEv7L2RIn9y5PrdCJhnMds03k=","technique/lateral-shuffle.mp4":"sha256-KTOa/PYXihe+O5Gi3MrYYXQJxOaWaX3GPfGQtjMpHNc=","technique/lateral-shuffle.jpg":"sha256-11n3DuzD0WHVcSBDUgEYbT9Lq64LziD2DrNqTPBNUjE=","technique/shadow-rope.mp4":"sha256-Qv2VY+sivBy1nQTmmPe2nzD4XcebztCsYcnmM5pK4RM=","technique/shadow-rope.jpg":"sha256-CF9N/9ddniSigYedCgfMzYMJ6c4FDbZxjoIK89nn5oI=","technique/shadow-boxing.mp4":"sha256-NTSXpgERCsCUNXRMhdCWaMnr/fT1/YgGPMUsrR02j1M=","technique/shadow-boxing.jpg":"sha256-AbngzBBIFdDy52LNB6gG00zUoWWq+6APY+BLQBmORAM=","technique/cross-march.mp4":"sha256-PAv2HDSf0Z2ooi10GwG36oKyCmcAfu16fH5x9J5jJ3g=","technique/cross-march.jpg":"sha256-j42v7ef8rzyWUXEcXLdqdVb2AO08eXS8C0zzg8VsXUU=","technique/goblet-squat.mp4":"sha256-mUoOe2ja8fj6Jtf5EGsDO27O7Zzh0J3NEDaAyoTHmkc=","technique/goblet-squat.jpg":"sha256-29EKLcYhzomzgrwenQtxcRoN2uQOIaa4cRyFFdw8kF0=","technique/deadlift.mp4":"sha256-y5xfvNB3OVUwsnGhKj3vYeJHRCHgqpD45POf9gN/Fok=","technique/deadlift.jpg":"sha256-h6ICzc61/0B3PyH+5+FTDiEZCPDDB5XmZM7dPRTWW/g=","technique/double-deadlift.mp4":"sha256-STJZTWaOQxwn4SmgAxa4L6YrfyR4q88A9pYM2BK1yiU=","technique/double-deadlift.jpg":"sha256-kYi++PQdBq/MVCvVDo8UDPUQKdublCA0w0xNi+A8SD8=","technique/row.mp4":"sha256-xm9sORSudOhirT2BzCtuNaHNLXykB0s+6z7Ze8n1NpY=","technique/row.jpg":"sha256-pA7+eso/R0bJvQU8Kaf2HJoR+kuvav4WNdBCOUactXg=","technique/knee-pushup.mp4":"sha256-fpyd7gMuDqYkuLYQd+2kZWUCllGzfOo9vMoFcTy9Lo0=","technique/knee-pushup.jpg":"sha256-t/JwwiLNHkYIfC0kLIlVmPIwv+SQqmUil7Nk/uUbZQA=","technique/pushup.mp4":"sha256-vB84oytYhHVLh9nV7JTvM11stgRqdrytccuyXZce6mI=","technique/pushup.jpg":"sha256-uK73TLE7R1+H8Kahs0n+wOrfR6MN1upB8JGXyj1xId0=","technique/lateral-raise.mp4":"sha256-PTdedSsAm0yq3SMY1kOa/SNXJnM2rWFHnmSxvN5KYrM=","technique/lateral-raise.jpg":"sha256-0+aswtM2boqdnFtFqJSnkFtQpIsI/EAGyWJlyFUPco4=","technique/split-squat.mp4":"sha256-d3BxJ2G+Z1YTB+FGcqUdltlO5xnPWz/71ejuRGcxOKo=","technique/split-squat.jpg":"sha256-qF7ZZBoSjdif5Ecb8LCWMKzEWpbvuN1k5QJuvTYcFDE=","technique/suitcase-march.mp4":"sha256-Cqd26Sxth2KbL0c8oQoiOMo3q74cjYt+4KF6rZiOEYs=","technique/suitcase-march.jpg":"sha256-AVKWFML9f3DE20ShuscLINUOYpg0pGlO0F8stEcZrZo=","technique/floor-press.mp4":"sha256-xf4Y9d/Vna58V2aVNaT1dDtkkmdw1kMD/k+8DaoM0Nw=","technique/floor-press.jpg":"sha256-sxWQbFTXtksCrquhwjAjV+YzqugOghEkxG/otC07fo0=","technique/hammer-curl.mp4":"sha256-U69Xw3+PyFjgFxwKokrwhKJE2X2Obu8cLGCChVEoB5g=","technique/hammer-curl.jpg":"sha256-ohSmQB4YTJoyqBKhpDC3QY+QXFdcv32NWMKvobhhg/M=","technique/stance-rock.mp4":"sha256-cPV9z/kSgadlpLPL+A31/hvJXZstzbIJuqLiML6O1vQ=","technique/stance-rock.jpg":"sha256-h5bR/Ntg0DOZIJl4GoOzfxH42Wa7BsSxH4qZUKKk6zE=","technique/stance-slide.mp4":"sha256-39y7f70uFDSJru2ude18Mc08QFXrAo0igD4wnLLG7Tc=","technique/stance-slide.jpg":"sha256-0BJIKf1MhIiuiL9GrvPXG+PpXTHPpZSrPd4rsB5EslM=","technique/weight-shift.mp4":"sha256-qbvcktY3wxqQB/eEzruZNIQqHnxB/3zgR96vp84uAKY=","technique/weight-shift.jpg":"sha256-nn19Hz7d0uWt4j52iZLQh08HW4zLIoNONQwGpzohYgE=","technique/turn-shift.mp4":"sha256-OckGTX6ReUapJUh2eFfaPjvy+g0fvLIY0NoRE8aKlRY=","technique/turn-shift.jpg":"sha256-AVqaxipPiDS3jlhOy1unFv3QMThlWHYdck3CaLvBt7k=","technique/quick-squat.mp4":"sha256-I/IWdHgZ+/mgL3OgOnJDD6p0a4zLE7G7t7lqIaRtmjY=","technique/quick-squat.jpg":"sha256-K74QiE9fCclCxoeA94E/QQcNcZKxGTlHypsscbLfCwA=","technique/loose-march.mp4":"sha256-dU2g4nV6+sq93pMQR0LI2+sGAIRYEBjnyd54qobbIJ4=","technique/loose-march.jpg":"sha256-o1nD3vHghnmZn27f+FlBPq3yDKvu7fx9PzUtipcPYJo=","technique/dumbbell-squat.mp4":"sha256-68i+zDiajEfO0opWriQXU+ZXbjWk8uMfVYT0E6udFgA=","technique/dumbbell-squat.jpg":"sha256-s8WUfpw9pHBo469Ctc5chNc6j0c6fpucGAZ1UZisUPI=","technique/calf-raise.mp4":"sha256-sihbe1gPzJcH6lHEmdEGWImkVbNcyQJ7yffqwGyZhSo=","technique/calf-raise.jpg":"sha256-roFhaCYVVcQmr9kCeA+nZy2RcB0Ln0ZLu0Disex44bw=","technique/bell-row.mp4":"sha256-2Gw+/IOwHjG6t+9au/8ckwVUbgFJQA4wGV6UUX0gheM=","technique/bell-row.jpg":"sha256-g4iMSclH/TRZrDWZ31+R9xrZpmT7BKTaNLUfHwciYKA=","technique/pair-squat.mp4":"sha256-R9ySl3lT3e4tloIiisA8DY7miBrKpxJhnLj/FYKdFAk=","technique/pair-squat.jpg":"sha256-isnHzXxoLlOdvyIbpGedU+ZLw5SO0x/XSzlfG0zHVeY=","technique/pause-pushup.mp4":"sha256-sSMWH94wmnJhVzc4qoRnf5YNl6T1h0nuxUbeHc82Ib8=","technique/pause-pushup.jpg":"sha256-uK73TLE7R1+H8Kahs0n+wOrfR6MN1upB8JGXyj1xId0=","technique/slow-pushup.mp4":"sha256-KziyrP54oEspSaOIH0dJVRa68GXQRzdruwHARJHf5yI=","technique/slow-pushup.jpg":"sha256-uK73TLE7R1+H8Kahs0n+wOrfR6MN1upB8JGXyj1xId0=","technique/staggered-deadlift.mp4":"sha256-Kpjeev2WFl2zuKK6w6pGdLfjiQt/TQ8zU4xJuRDZl8A=","technique/staggered-deadlift.jpg":"sha256-3dG4JnxEqAYdsvRhPgT3qf7KzKuatEwhLS25P2jfBIc=","technique/pause-row.mp4":"sha256-OMzQJuMDudEedZOZITrs7PmHyjqvB5eJSnIRoM6es6o=","technique/pause-row.jpg":"sha256-pA7+eso/R0bJvQU8Kaf2HJoR+kuvav4WNdBCOUactXg=","technique/pause-squat.mp4":"sha256-Q5u7ywoJrxINIrJlMyua89sNMk+V+3OwaHmopYAFWcA=","technique/pause-squat.jpg":"sha256-isnHzXxoLlOdvyIbpGedU+ZLw5SO0x/XSzlfG0zHVeY=","technique/pause-split.mp4":"sha256-sbiYKUiLiq6ZalLzfJUCm6+dkDv3J2NIb/BzT6LoZxE=","technique/pause-split.jpg":"sha256-qF7ZZBoSjdif5Ecb8LCWMKzEWpbvuN1k5QJuvTYcFDE=","technique/pair-split.mp4":"sha256-B0GXoKWQPADu+x5qieDssre7WlyOPqBdNFyeLjcGe6A=","technique/pair-split.jpg":"sha256-Zk9/I3DRkg8zsVvWngQOkchcqSMnoQh/OfyyiXf0YS8=","technique/slow-press.mp4":"sha256-/qWrLMj6aF26KVvoYmJ0PTYXHPxqNkeSgwUTcbn+Xeg=","technique/slow-press.jpg":"sha256-sxWQbFTXtksCrquhwjAjV+YzqugOghEkxG/otC07fo0=","technique/slow-calf.mp4":"sha256-NjXjBnK2ScqLLFBnXPF3cJzaIs3EQC+9GTrTMdqFvIA=","technique/slow-calf.jpg":"sha256-roFhaCYVVcQmr9kCeA+nZy2RcB0Ln0ZLu0Disex44bw=","technique/slow-march.mp4":"sha256-Mxu2GvztjkHufueBQ4AND5GccVxBmAZTgL3JtKFLphY=","technique/slow-march.jpg":"sha256-AVKWFML9f3DE20ShuscLINUOYpg0pGlO0F8stEcZrZo=","technique/hold-march.mp4":"sha256-JEY4eUoqfC0/EySnXTkhHhdfOOzQ5//iaKRyGAqGzaE=","technique/hold-march.jpg":"sha256-AVKWFML9f3DE20ShuscLINUOYpg0pGlO0F8stEcZrZo=","technique/box-stance.mp4":"sha256-Jc4lJiEf6sTdlreo3mgzcBiVl7pcdBlhJxUHY5VuD18=","technique/box-reset.mp4":"sha256-wINJeCTvD9ol7RLFNrzd61kccLiRIZocQjE9E5/ut8Q=","technique/box-back.mp4":"sha256-yUWZZlsElctadwSPMz3s4buZlRm1//d/Tf2+k/gaYaw=","technique/box-angle.mp4":"sha256-v18phlzZHes0sYV2lNIKcbjGIytegiYjylbdP6PxVBg=","technique/box-guardSide.mp4":"sha256-lHk5IwAxplGpW3zt742WJB9y/rXLpJCVdwqg4+DzGKE=","technique/box-stepJab.mp4":"sha256-Htu28I5qx2SLPYvuIqNvqFrzw1K3wTKu1NUQhYS4hFA=","technique/box-doubleJab.mp4":"sha256-WY3Pg3MmP778AKVofWQI28todhkzl7XssOfi2r25t+E=","technique/box-left.mp4":"sha256-93cjDVLTnqMG4cg9VfNaIEAzDF8Vjyl9S/ypESn+1Ro=","technique/box-right.mp4":"sha256-R1y0brE/3jXu6JQL7Eqe6Wgxq8NwUwd15Brb3fI1xsI=","technique/box-parry.mp4":"sha256-axPhTn1tQmaPgIcYyGQRAXZmdhAQvvSFqvX9ecEG3mU=","technique/box-cover.mp4":"sha256-YpqaiLT0zhpDLEwJEnxKK2paSsd4zYgBZIE4K908bPs=","technique/box-two.mp4":"sha256-Q6loPtd898g7pVJNTBAYO96XFFFo27pUBltIYzV4O2M=","technique/box-jab.mp4":"sha256-aXf6jXRlkLBrNkrFJQy+qQ4gmGxP+h6eEYOJrCFXjYc=","technique/box-slipL.mp4":"sha256-fWrEMHICzejRmTRbJm3aKQZxyCi10s5A/9IExeS8Oi4=","technique/box-slipR.mp4":"sha256-RyNds03Wz7/ksPYE8+v8KKyNQgJz2W/pGctPa/MsncE=","technique/box-three.mp4":"sha256-p8NyTzXgEyBUp+XM3l1kcXkj8kSHisLP3iwrj+nq9gQ=","technique/box-four.mp4":"sha256-3JNGIuglirNK1nrg5EkQZfjqxe0uMUgOlUXZq/7dAak=","technique/box-escape.mp4":"sha256-PkDwmXhnX3gmfWFQUpM8WyPzayieOdlYZZ/0bZ6WCrk=","technique/box-change.mp4":"sha256-H1OmcVxbbiXYlvsmgsQWwIk+AD2LVU3hwY8SKnrM8Rw=","technique/box-returnL.mp4":"sha256-qZEmNzs0ysS9rLw3Ub8fyTL4Q0fIhsvI9qVrDsvAmzA=","technique/box-returnR.mp4":"sha256-wbYB0L9q28yLPjFMQx8MO+SFuQaiwNSP2pqI3dWPvbA=","technique/box-block.mp4":"sha256-KmEu4Kd7N23eUqqrGnr4PyW9u6PeMSobaY7MuqNTSgM=","technique/box-burst.mp4":"sha256-PWLg5eiAdq7gxIO/ivUW42uv99j88Vg1NZe46SDynjM=","vision/LICENSE":"sha256-hwfu8FM5h+/FsVXWR2HutuIHk/ULm9Gmja0c9HGdDtg=","vision/NOTICE":"sha256-RCEJF+b5fsYtUP31kQMld5+mGzAHy+r2iEduvv/QQ9s=","vision/vision_bundle.js":"sha256-df46EziFmkU3VGEE1ezqqrAcy7P+hTI9lmfNzY3TxH8=","vision/vision_wasm_internal.js":"sha256-Z7StZ5RJcSs3EfKXmlgPiTmA4F5szsdMiRSQlDh+2LQ=","vision/vision_wasm_internal.wasm":"sha256-GaUhI/EwEbwQZVbVxA9d7aki4BIg67msypsscpK9ASI=","vision/pose.task":"sha256-UTSjqtJ6WLk9oAiNQx82baNitE48z740YrOCeoOQEbE=","coach-lift.pcm":"sha256-zcJuKyG470eUPSkSm69kwf+HDITRxZc6cM51zeqaBsc=","pwa-register.js":"sha256-vwM/kOaOMiJkWIf1vrEmkbUV/6BDfwV7nv2jXYZTYig="};
const urls = new Set(paths.map(path => new URL(path, scope).href));
const optional = new Map(paths.filter(path=>path.startsWith('vision/')).map(path=>[new URL(path,scope).href,path]));
const index = new URL('index.html', scope).href;

// Safari requests ranges even for short inline videos. Serve them from the offline copy.
async function videoRange(response, range) {
  const match = /^bytes=([0-9]*)-([0-9]*)$/i.exec(range);
  if (!match || (!match[1] && !match[2])) return response;
  const file = await response.blob();
  const start = match[1] ? Number(match[1]) : Math.max(0, file.size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), file.size - 1) : file.size - 1;
  if (start > end || start >= file.size) {
    return new Response(null, {status:416, headers:{'Content-Range':'bytes */' + file.size}});
  }
  return new Response(file.slice(start, end + 1), {status:206, headers:{
    'Content-Type':'video/mp4', 'Accept-Ranges':'bytes', 'Content-Length':String(end - start + 1),
    'Content-Range':'bytes ' + start + '-' + end + '/' + file.size
  }});
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    // Leave room for a camera started during the first offline installation.
    // Over a hundred queued technique clips can starve the live request.
    const required=paths.filter(path=>!path.startsWith('vision/'));
    for (let i=0;i<required.length;i+=8) {
      await cache.addAll(required.slice(i,i+8).map(path => new Request(new URL(path, scope), {
        cache: 'reload', integrity: integrity[path] || ''
      })));
    }
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'rounds:use-installed-update') event.waitUntil(self.skipWaiting());
});

// Training plans change more often than the model. Keep a previously opted-in
// download offline only if it matches this release, one file at a time.
async function keepVision(oldName) {
  const old=await caches.open(oldName), current=await caches.open(cacheName);
  for (const [url,path] of optional) {
    const saved=await old.match(url);
    if (!saved?.ok || !integrity[path]) continue;
    const digest=await crypto.subtle.digest('SHA-256',await saved.clone().arrayBuffer());
    if ('sha256-'+btoa(String.fromCharCode(...new Uint8Array(digest)))===integrity[path]) {
      await current.put(url,saved);
    }
  }
}

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const owned = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== cacheName);
    for (const key of owned) {
      if (optional.size) await keepVision(key).catch(()=>{});
      await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.hash = '';
  if (request.mode === 'navigate') url.search = '';
  const key = url.href === scope ? index : url.href;
  if (!urls.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const stored = await cache.match(key);
    if (!stored && optional.has(key)) {
      const response=await fetch(key,{integrity:integrity[optional.get(key)],redirect:'error'});
      if (response.ok) await cache.put(key,response.clone()).catch(()=>{});
      return response;
    }
    if (!stored) return fetch(request);
    const range = request.headers.get('Range');
    return range && key.endsWith('.mp4') ? videoRange(stored, range) : stored;
  })());
});
