# Fixed margins set a ceiling

Stop searching for more masks in the table body. With row sum R, column sum C and grand total N, any target lies between max(0, R + C − N) and min(R, C), inclusive. The lower endpoint follows because at most N − C units of this row can be placed elsewhere. The upper endpoint follows from nonnegativity.

If even this interval contains fewer integers than requested, no selection of additional body masks can meet the target while those totals stay public. A row total of 1 allows at most 0 or 1 in any one position.

Consider combining categories or withholding a margin. Either changes the publication plan. This checker requires all margins and must be rerun on a new, compatible input if groups change.
