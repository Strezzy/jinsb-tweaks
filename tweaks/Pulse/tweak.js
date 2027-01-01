// SPDX-License-Identifier: GPL-3.0-only
// Pulse 0.1.1 | experimental JinSB source
(() => {
  const V=cls("UIView"), tag=73148102;
  let last=new Map(), active=true, stop, warned=false;
  const enabled=k=>pref(k)==null || !!pref(k);
  function remove(v){
    const halo=v.viewWithTag_(tag);
    if(halo) halo.removeFromSuperview();
    v.layer().removeAnimationForKey_("pulse.hop");
  }
  // Rounded-square alpha mask. The outermost pixels are fully transparent.
  let feather;
  function glow(v){
    if(v.viewWithTag_(tag)) return;
    const image=v.respondsToSelector_("iconImageView") && v.iconImageView();
    if(!image || !image.isDescendantOfView_(v)) return;
    const [x,y,w,h]=image.convertRect_toView_(image.bounds(),v);
    if(!(w>=28 && w<=110 && Math.abs(w-h)<3)) return;
    const snap=image.snapshotViewAfterScreenUpdates_(false);
    if(!snap) return;
    const pad=w*.5, size=w+pad*2;
    const halo=V.new();
    halo.setFrame_([x-pad,y-pad,size,size]);
    halo.setUserInteractionEnabled_(false);
    halo.setAccessibilityElementsHidden_(true);
    halo.setTag_(tag);
    if(!feather){
      const bytes=cls("NSData").alloc().initWithBase64EncodedString_options_("iVBORw0KGgoAAAANSUhEUgAAAMAAAADACAQAAAD41aSMAAAaj0lEQVR42u2d+7OW8/rHZX/3t629t+20Yzl03laiI+l8mApRUdG5Ka1CjZQQS5oJRSZSjQ4TaVqDTtSEcSiZRghTJlYiO1QiJlYIoe3r+r6uz+e+130/p7WeZ/Ws1v20P8/1D7wP1/W+rs/9y3OcHOeqKstJ4AxwBrhyBjgDXP1XGFAtR+oYM6BaDleOG1DtGKkcNKDaMVg5Y0BqCsfnSB1FE46O9MfnaB0FGypX/nhCf8qRKt+IyBlQtvhhcv8T8UplRCWZUBniJ5M+IPjniFeiFWXZEAEDUokfK71P73/jqnoEKh5TrBWJNmTVgsoUPyx9rNx/iWjFWpJoQyWYkH35A/ED6QPZT/CqRgTLxxZYEWtDrAlZsqAyxfel94VXkn819beIlkXnm+Eb4dtQKSZkT/5k4gfS+7L/nTqR+kcES3EpPt+KsA2pTDhiC45U/nDvx4vvS2+Ft7KfRJ1MnRLBUlyKz7fCGuHbkGhCsjk4Cgak7v1Y8Wt44v/dE97KfqqcRv2TqhmxUkyK7dRSK/7h2eCHUqwJqeagkg1ILr/t/bD4sdJb4VX00+UMKk/ONHVWRMqiyTPYTjdm+EbE2hA2IXYOKmxBNuX3M79GSHxf+tM92c+Ss+UcqUXVpupEpBSLYjoHdGd5VpxeakNgQo3QTsiSBUcif2z0BL1vxde+96W3wtcykteVelJfGsi/IlYNQFUPdHWMGdYI3wadBWtCeA7io6hCFlRE/mS9r/L7wWM734qf50mvwteH5rmSLw3lPGkk51MXRKQUSyNQNQTduaCsb4ywNuSVmqCT4IeRf6CmnoMsG5Cs+8PRE/S+jR1f/HPoJyt9PgRV8ibSVJpJc2khF0aoWoCoGciaGDvOA621oTYMfBNsHCXOQdiCjKcgW/L7vX9ySHzt+3ql0jeBoIreUlpJa2kjbaVdhKotiFqDrKUxoxlofRvqmVkITDi5dA6yYkFF4ie5/Cd6wVOT5NTOt+I3ZLQbG+lV+DZQ7SCdpLN0ka5Ut4iUYukCqk6gawdKNUJtaAz6hp4JOglnwO40bw7SsSBLBpQtfzh6tPfPJDlre+Jr3zeXiyDUVtpDrwtkL5Xucrn0kJ7Si7oyAqU4eoLocpBdCsIuIG0P4lYgb25mwZpQG2ZnmjkIR9ERWlCR5Zsovx89Z5jgqctFkU/vWPFb01Mq/SXQ6wHVq6SvXC39pL8MkIERqQGg6QeqvqDrBcruoFUb2oHemtAIRg1gVsvMQRBFiRZkuIzTNyB8+ySTvyYp6ff+eayyZkb89gx2V7kMUldKH7kGqoNlqAyTa2WEFMjIiFQBaK4F1VDQDQBlH9D2AHVX0Lc3JjSD0Xmlc5AH2+QWJN5DR2hAsvhJlP80T/46XA75jGxTVlkr0/nd6Kae0htSA2WIDIfqKLlBxsiNMlbGUeMjUIpjLIjGgGwUCIeDdCCIe4O8Owx0ElrBqCnM8mFYx7PgtDItSHMGKi7/CSH5Nfl17TYgLbX3W7LIOprO70k39aOvhkHseijeJDfLrTJR7pBCmUTdFYFSHIUgmgiym0E4BqQFIB4M8j4w0EnoCKOWZg4awlJXsm6DwIITKmpBZvFj0z+5/HVN9DTmeriYjulMivagh1T84fTVaIhNgGKhTJYpco9MlfvkfpkekbofNFNBNQV0haCcANrRoB5uTOgNk0tg1A5mLWCoUVQ3hQXJN0EFDUjd//7habM/kL8Jg9qaU64Lo9uLpTaIPhpFR42jt1T6e2SaPCAPykyZLXPkEZkbkXoENLNB9SDopoFSbbgV1GNAPwwWV8OmO6w6wO5CWAYW2F3gH6UVmIF0+z8+/e3db1dvWH6Nnm5yBV3Tn5VWQB+Nk9vkTnpLpZ8J0bmyQB6VRbJYlkhRRGoJaBaBagHo5oBSbZgC6ttAPxoWQ2HTG1bdTBSFLbDr2L4LytoEFTAgMX5il6+9++3qDeTvZKKnL0tsuFzHaruFXlLxZ8gsyC2Ux6H7pCyTFfK0PCOrZHUEahVIngbRMpAVgXAhSGeBWE0ohMFYmAyHUV8TRZ1CFth1bN8Fics4rRjKNH6C9D/F3P1nm9Ublr8nAzuYs24098XtDPNUqMyW+fIYffYUNFfJGnleXpSXZK2si0itBc2LoFoDuhWgXALa+aCeAfrJsBgPmxGwuhp2YQsaGAvOMBYEmyCjGKpI/9v01+V7Fldxfe6CxjHyD2Fox7DICuVuFtzDMg86RfTXM/KsvADZ9bJBNsrr8qZsiki9CZqNoFoPuhdA+Qxoi0A9D/TTYVEImzGwGhJjQWOY10eBs7xlnBhDacxAZvnv9/9J3vKtxcMkn9OsBcupY6n8I7mpb+W0u5cOmsNAL5GlUHqOLlsvr8kb8rZslndlq7wn70txBOp9kGwF0WaQvQHC9SB9DsRLQb4QBjNgMglGN8LMt6AjjFvAPB8FannL+KRyZiADA1L1v350DsePLt/zuY4v5j7oRkIG8k8mQR8iSxfJE7KSnnpJXqXL3pItUN0m22WHfCw75ZOI1E7Q7ADVNtBtAeXroH0J1CtBvwgWD8FmcsiCHrDtAOtmsNdlHI6hGjHXULkzkFn/B9ePjR9N/6Y8UNpxol3BkhrMmFr57+OWmM9tsZQl9wI9tZHuepdu+xCqn8ou2SN75Qv5UvZFoL4EyV4Q7QLZxyAsBunbIF4P8tUwWAyTmTCyFhTAsi9su8C6Jex1E9gYCl9Dac9AOgs4fP37/a/Hp40fTf/OXMm9uRNGkJRW/oc56ZbIctbay2TrJvqqWD6i03ZBdZ98LfvlGymhDkSgFMc3IPoaZHtBuBOkxSDeBPKXYbAcJgtgZC0YA8uBsO0Oa90ENobO8a4hfxXHzkAZizjz/vfXrx6fjRjCVib9e3EpD+dWmEBaTqNfVP4VJOk6OukdBns7tHbTaV8b4b+TH+Sg/Cg/RaR+BM0PoFIjvgblbtBuB/U7oF8HixXGgpkwmwTD0TDtD2PdBK1QoJE5SONXcZozUL4ByfI/z6zfhpxiFzGIXU36D+VaHs+9cC+JOd+T/xXSdDPdtEM+o7dUfJX+Jzkkv8iv8pupw1VcFsWvIDoEMrVBTdgL4h0g3wyDVzwL5sPsXhiOh+lQswm6wv4iVGhoVnFeGXsgAwOSL2B7/2j+B/1/vjTnFugklzGQg8jGsVzMd3MzzCU1l3vyb2Gx/ZuO2seIH6DPfoaoiv4f+V3+L0L1O4jUjF9AeBCk+0G8G+TbYGAtWA6rubC7G5ZjYTsI1pfBvjUqnB+aAd0DsbdQmYs4vQDy7/9w/tv+b8890FP6yTAG8xYycjpn2yIW1xpGV+X/gGHeI1/Jt/I9/aXiW+n/oKL0UzzWBjXhJ9B+C+o9oP/AWLAORkthNgeGk2E6Gsb9YN4NBfwZCPaA/x5II4TSDyD//rf3j+a/9r+u3z7cBaNkHMM5lVW1kNNtNctrI+O7DQKfM9AldNUhI370pE+0QU04BOISkH8Og20w2Qij1TBbCMOpMB0H48Ew11WsM6B7ILiFylrE5RiQ/ALSAPIXsL3/83kH2vzX/h/ObXCbTGFA55GVKznfNrDAihnhPZA44MlvOz/qPzsJ1oIDoN8Di2LYbIDVStjNg+UU2I6Btc6A3QONUcS+B/xFHB9CKS6hzANI37/1uX71/rH5b/v/Tm6E2Tzfl/KAWc8Jt5Ultpsx1u7/hXz9PQfED0z4HcS/mCn4ChY7YLMJVs/C7jFYToOtnQG7B/QWOg9V9E2cYQhVJIDsAm4hbXmM9JBrTP7favp/vhTxhH+Jgd3CGfcZi+xb0/2Hc6L34+fgsJmCb2HxGWy2wOol2BXBUmfgVrMHrkGBLijRIrSIMwqh9A2IDaAmvALbcwlfyaOkQG4iFafJLLpjGffCq7wji8nOvdwS33vhk1vy+1OgQfQ9LPbCphhWr8JuGSxnwbYQ1gWwvxIV2qNGk7gQyqIBwRPMvgCCANIFPESu53EyWR7gSFti+v91nvIfMbia/j/lqPyBBT+ZTbAbRu/CTGdgCUwfgPEEmA8xizgcQnoJJT7H0jSgvA2gX0BrewHUxgsgXcAT5R7eiQvlKZP/b5n+/4IHjaa/Xj65+tOLSDfBN7DRGXjL7IGnYDoTxhPNIrYh1MYLodrmy2gGW6A8A5JtgHPNF6B23MC9ZEBpAM2Rx3kvviCvkZYfyi665jseNb/lXPrHb4LfYPEdbHbBagvsXoDl47D1Q2gAKnRDDf0qdG7SLVBhA+JXcOwG6CCXylXmArrZC6AiWSVr5Q0uho9JzW941mv/56781gKdgR9gsxdWW2G3FpZFXgjdbC6hq1CiQ9wWSHsNZ7qC7Ru4qbcB+spQucFcQA/KAnmS1+J6VtU2+ZTLoSSn8z9+D5TA6FOYvQ3DNTBdAGO9hG5Agb7eFmjqvYczWsPprOATkqxgfQNfLldziPkb4FHug+d5rmzmZLMBZM/PXP/Zc9SG0HbYbYDlMtj6W2AYKlxu3sOJa/iE8tdwujdQ8AhrYD5C2BXcT66VG+UOHuezZRHZ+CK38rs8W/Zwuh0LARQOof2w2gG7jbBcAdvZsL4D9teigl3D+kGiQcJjLIsGhG+gtuYjRH8ZIWNZRvexlBbL0+YE9TfAQfk15wPID6FfzSVkt4Ceok/Ddg6sC2E/AhX0g0TbFHdQpRhwofkKZG+gcTJJ7pdHzBtgrbwp75kTtER+NBfQsfDTS+hHGOkp+h4M15q3wCOwngR7ewd1NXdQpRtgP0MER+hAGWkMmO7dQOtkk7wvn8iX3go+dgzQNfwlzN6H4TrvDppuDBiJCsEhaj9HZNGA6mUYcKUxYLzc5Rmw2hhQDMx93hv4WDLgAKw+gZ0asNoz4C7YjzSfI1IbUL3qDDh8zBhw2BngDHAGOAOcAc4AZ4AzwBngDHAGOAOcAc4AZ4AzwBngDHAGOAOcAc4AZ4AzwBngDHAGOAOcAc4AZ4AzwBngDHAGOAOcAc4AZ4AzwBngDHAGOAOcAc4AZ4AzwBngDHAGOAOcAc4AZ4AzwBngDHAGOAOcAc4AZ4AzwBngDHAGOAOcAc4AZ4AzwBngDHAGOAOcAc4AZ4AzwBngDHAGOAOcAc4AZ4AzwBngDHAGOAOcAc6AnDXA/YFDFgxwf2FSxX9h4v7EJ1J/4uP+xqpK/8bK/ZFbFf2Rm/srwyr9K0P3Z55V/Gee7u9sq+zvbN0fOlfxHzq7vzQ/6n9pXtYdFL+G7RboI0PkepnghZC+BfQUfVc+kt10zYGc3gN+/h+AyW4YvWtOUH0D2ACaAPMhKGA3QOIKTuMGSs+A2DUcbIH2con5HOGH0Cx5jPvgOXmVVaUzsJfT7XsuiNy0wMp/CAb7YaL9/zbMnoPhYzD1A0g/Q1yCErEbIO0VnIkB4S3gP8ZsCA2T0eYSmiHzWU86AxtJy+3yGZfDtwywPUf/yLn01/PzIAz2wWQ7jDaa/i+C5QxzAY2GuQ0g/xGWbAMckQGJW8A+xoIQukx6m0tonNxJV8ymO5aaPbCJi2EHg/sVB5xugsM5NQXa/YdN+pfAYDdMtsJI838pDGfD9E4Y6wXUGwXCART7CCt3A6Q2INVjLAihxnKR+SLUk5egLuLbzAzMIyFXcilskHcY2n/zetRNcNALolyYA+19Gz4HTfrvgUUxbDbAaiXs5pn+v80s4H7mI0Q7lGgcF0CpH2HlGJBeCOklpB8k9D2si9jOQCGP84e5EJ6Q1fIyA7uZh8tO+RwSJZ4F/zEW/BFh8f8wl4+VvwTkn8NgG0w2wmg1zBbCcCpMbf/rAtY3sH6E0Aso4wAq34BkIZTnvYeb4Hx7bmCdAd0Dt3AZTOdCXsSgrpF13Axb5AMI7GGMv2WZ/cRQqwm/R9CGP7zOV/F/Aen3IP4K5DthsAUm62C0FGZzYDgZppr/2v/dUOAilLBv4LxMA6g8A2JDSC8hfQ8Hi1hnwO6BQVwEY+V2uZsBnSuLZTn3wivGgm2M8G4W2X4TRT8bEw57NkSnVPrDRvyfTfTsB/FukG8z8r8Cm+Wwmgu7u2E5FraDvPzX/g8WsL6B7QUUG0AZGJA6hGowWv4M1CqdAd0DPeRqGSrXyXiG8155iDthCe9Fa8FmEnQHd8ReBvob3pQ/0F+HIPordH8zZlRtWRS/gugQyH4A4Tcg3QviHSDf7Mm/AkbzYXYvDMfDdCiMe3j5b/u/Vmn//x2l0gygdAxIfI4FM9DI3EIduYR7SX+W0mgeJ5O4EWbKAs+CdaTnO9wQ2xnm3bwn1YQSY8NB+RHC0agfQaPSlxjxvwDpThBvBflGGFj5F8BqGuwmwHI4bHvBuqO5fxqF+j/xCXYEBiRfxOE9kG++CrUxq7g3j5IR3Aa3kpH3sarUguUk58vcD5sY5GLekjtlF721D5L7jRElDHvVV4kRfj+o9oFuFyg/Au0WUG8A/RpYqPwPw2oy7MbAciBsdf22MV+A8mPyv6wFnKYB5c1AcAs14PptyiuwHY+RK6Qvd0GB3OhZMJORXcziWs35tp5OepunfLF8KB/Lp5DcA9Uv5EsoV319CZK9INoFso9BWAzSt0G8HuSrYbAYJjM9+W+E4WCYXgHjdjBvigINQvdPhv2fjgGp9oB9D+gqbiYXSwfuAd0EQ2SkZ8E0EnMud8MTXM/P8oZ8lTR9i77aymLbTr5+TKd9EpHaCZodoNoGui2gfB20L4F6JegXweIh2Fj5R8JQ078bjC+Gua5fe/+nzv8KGJB6BoL3QE3zJrYx1IJbQDdBz5AFk1hYMzjbFjLAS3nCPwel9fKavEF3babHtsp78j7dVvX1Pki2gmgzyN4A4XqQPgfipSBfCIMZMJkUkr+nSf/WsLbxU8t8AQ3u/wz6Pz0DwjMQv4pr8wBvyDtQN0GnUgsKSMoJ3At3czU/zNvxMSmSZVB6lqFeC8ENDPjr8iYpG416EzQbQbUedC+A8hnQFoF6Huinw6IQNmNg5cvfyaR/Y5jX9+InvH4z6P/yDUg1A0EM1TGboEmMBYNZVKM5125ncKfSQbNJ0cfop6e4J1ax1p6XF+mytVwY0ai1oHkRVGtAtwKUS0A7H9QzQD8ZFuNhMwJWYfmbmPSvExM/ZfV/hgaUPQM2huw1dLY5SMMW9GBJDeRUu44Hyy10zxQSdIbMIksXyuN01pP01wp5mj5bxZKr+loFkqdBtAxkRSBcCNJZIJ4G8kIYjIXJcBj1hVlY/n8Z+e31Y+Mn4/4vy4BUe6B6zDVU0xykdUMWdGRBXcGZ1p/HSgGdM05ukzuNCQ9wS8yB3AJ5lNW2mD4rikgtAc0iUC0A3RxQPmDEvxPk42BQAJP+MLoCZh1D8tc1x2fNmOuneib5n64BiRZoDNlNYJdx2ILW3AdduJJ7MbCDZJiMIj3HscIKGeZ7jA0PQnE2RB+BbjTqEdDMBtWDRvp7QFoI4nEgHwWDQTDpBaMuMGsdI79dvjb9Y6//tOKnPAOSxZD/ac7fBHYZBxY05ja4mAu5s4mi3tKP5BwOjdFyE4tsorFhChSnclffz4KLRt0PmqmgmmKknwjSm0A8CuSDYdDbRE9nWF0Mu8Yh+e3yDdLffn5LO37SNyBZDCVaoOu4IadZMx4oGkVd5TKWVh9jwjAG+Xo66ia5md6aKHdAdBJ1VwRKcRSCaCLIbgbhGJAWgFjF7wODy2Ci0dMSZhfAUFdvcvkz7v/yDCjbghohC2p667g+l/H5vA8vlFZ0TCdSszsUess1LLEhdFQBfXUDFG9ktY2jxkegFMdYEI0B2SgQDgfpQBD3Bnl3GHSCSSsYNYVZPgzt6q0Zkr9GReUv34DEGEpuwameBbV5mGgU6RxcRGK2Z3R1EnrIlXTTNTKAvhpKd13LWVfAwyYaVQCaa0E1FHQDQNkHtD1M53eGQWuYaO9r9NSD4dne6i1L/uPTkz8TA+I3QaIF+i44i3dhXYY0XxqxrJobE3QSupCi3SHVS67inLua4e4P1YERqQGg6QeqvqDrBcruoO1iOl/Fbw6TRjBqALNaMNS7P7n8iemfBQOSx1C8BSd67wLdBv4cNGRkrQmtpC2dpDZ0k0uhdzkke0K1F51W9aU4eoLocpBdCkKVvj2IW3ninw8Tv/c1+e3df2JS+f+UmfzpGVCeBf5RqhboNtA50JVsTWjE3dCM66ElhNrQUx2g1xmSXaluESnF0gVUnUDXDpStQNsC1I1Bb8XXtau9r8l/inf3x67eCsmfuQFlWRBE0emkpIaRNSGf9NRZUBsuNEa0hmRbqEan2oKotRH+QiO99v15ILfia/Dkmd73oycd+bNoQDoWhKMoMOEcBrcul4NvwwVQawrB5saM6FQLEDUDWRMQ+tLXB3lt0/m++OHoyYr86RuQbBmHLfC3gZ0DG0a+CWebWbA2nAu1hhBsBE21IxqlWBqBqiHozvWk174/u1R8Gzx+79vkT5T/+Ezlz8SA5FNgj9LEOdAw8k04g9VlbahtjKgHwQbQjFY1AFU9I3xtT/ozQe6Lr8GT2Pv+4VnB7s/UgEQLEqPImvA3zwQbR74NeZ4R50BQzVA7olG1jei1QGaFzyuV/lSv8080vW/F/0s5vV8tE00zM6A8C8JzEJhwcqkNNY0R1oozjR3RKIsmz2A7HZS+9CeHxA/3ftbkz9yAVBYEURSYEG+Db4RaoWZEq/5pZPeFj5c+VvzY6DkC+StiQDILwnMQNsGfBWuDNcK3InplZbfCW+n9vo8XP9z7RyR/xQyItSB+DmJNCGzwjfCtiF5Z2X3hA+mTiZ+s96tVRMuKGZDcguQmhG2wRlgrolh/9YQPS59a/CzIX3ED0jUhsCEwwjcjauVj84UPpK8k8Y/UgFQWhE0I2+AbYa2IYlUPCR+WPl78rMl/pAaUb0KsDb4RQVWPQMVj+nMS6StF/OwYEG9B2IR4G8JWRLUCpInSH5/A9bgoGJDMhOQ2xFoRzQpjLUv6atlRLlsGlG9CvBFRrnjclSR+tg1IZkFyI3KlUvE5LqoGlG1DtZwXvlr21aoMA8o2IXerUpSqLAOOLRsqUaPKNSD3bah0dY6GAblnxVHU5Oga4MoZ4Axw5QxwBrhyBkSl/h92M9nnNUcKXwAAAABJRU5ErkJggg==",0);
      feather=cls("UIImage").imageWithData_(bytes);
    }
    if(!feather) return;
    const mask=cls("UIImageView").alloc().initWithImage_(feather);
    mask.setFrame_([0,0,size,size]);
    halo.setMaskView_(mask);
    snap.setFrame_([0,0,size,size]);
    halo.addSubview_(snap);
    const a=cls("CAKeyframeAnimation").animationWithKeyPath_("opacity");
    const intensity=Math.max(.05,Math.min(.65,Number(pref("strength")||32)/100));
    halo.setAlpha_(intensity);
    a.setValues_([intensity*.58,intensity,intensity*.58]);
    a.setDuration_(3.2);
    a.setRepeatCount_(1e8);
    halo.layer().addAnimation_forKey_(a,"pulse.breathe");
    whenGone(halo,"removeFromSuperview",0);
    v.insertSubview_atIndex_(halo,0);
  }
  function hop(v){
    const a=cls("CAKeyframeAnimation").animationWithKeyPath_("transform.translation.y");
    a.setValues_([0,-3,-6,-7,-6,-3,0,-1.4,0]);
    a.setDuration_(.43);
    v.layer().addAnimation_forKey_(a,"pulse.hop");
  }
  function scan(){
    if(!active) return;
    const next=new Map();
    for(const v of views("SBIconView")){
      if(!v.window() || v.isHidden() || !v.respondsToSelector_("icon")) continue;
      const icon=v.icon();
      if(!icon || !icon.respondsToSelector_("badgeValue") || !icon.respondsToSelector_("applicationBundleID")) continue;
      const id=icon.applicationBundleID();
      if(!id) continue;
      const raw=icon.badgeValue(), n=raw==null?0:(typeof raw==="number"||typeof raw==="string"?Math.max(0,Number(raw)||0):0);
      const key=String(v.hash()), old=last.get(key);
      if(old && old.id!==id) remove(v);
      const same=old && old.id===id, raised=same && n>old.n;
      const only=!!pref("newOnly"), now=Date.now();
      const until=raised?now+3200:(same?old.until:0);
      const run=n>0 && (!only || now<until);
      const bounce=run && (raised || (!only && (!same || !old.n || now-old.time>=4500)));
      next.set(key,{v,id,n,until,run,time:bounce?now:(same?old.time:0)});
      if(run && enabled("glow")) glow(v);
      else if(!run && same && old.run) remove(v);
      if(enabled("bounce") && bounce) hop(v);
    }
    for(const [k,r] of last) if(!next.has(k) && r.n) remove(r.v);
    last=next;
    if(!last.size && !warned){warned=true;log("Pulse: no supported app icon views. Check JinSB and iOS compatibility.");}
  }
  function clear(){
    if(stop) stop();
    stop=null;
    for(const r of last.values()) remove(r.v);
    last.clear();
  }
  function tick(){
    try{scan();}catch(e){active=false;clear();log("Pulse paused: "+String(e));}
  }
  function start(){
    clear();
    if(active){stop=every(1.5,tick);tick();}
  }
  onSwitch(value=>{active=!!value;start();});
  onPrefs(start);
  start();
})();
