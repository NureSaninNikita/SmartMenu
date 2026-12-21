IF COL_LENGTH('dbo.dish_photo', 'is_homepage_eligible') IS NULL
    ALTER TABLE dbo.dish_photo
        ADD is_homepage_eligible bit NOT NULL
            CONSTRAINT DF_dish_photo_is_homepage_eligible DEFAULT (0);
GO

UPDATE dbo.dish_photo
SET is_homepage_eligible = 1
WHERE image_url IN (
    '/menu-images/oblaka/003.jpeg',
    '/menu-images/oblaka/009.jpeg',
    '/menu-images/oblaka/014.jpeg',
    '/menu-images/oblaka/039.jpeg',
    '/menu-images/oblaka/059.jpeg',
    '/menu-images/oblaka/060.jpeg',
    '/menu-images/oblaka/065.jpeg',
    '/menu-images/oblaka/067.jpeg',
    '/menu-images/oblaka/081.jpeg',
    '/menu-images/oblaka/091.jpeg',
    '/menu-images/oblaka/096.jpeg',
    '/menu-images/oblaka/127.jpeg',
    '/menu-images/oblaka/136.jpeg'
);
GO
